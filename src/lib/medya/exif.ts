import 'server-only'

import sharp from 'sharp'

import { imzadanTur, kabulEdilirMi, type TanınanTur } from './imzaTur'

/**
 * Yüklenen görseli EXIF'inden arındırır — ORİJİNALİ YENİDEN KODLAYARAK.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ NEDEN GEREKLİ: TELEFON FOTOĞRAFI EV ADRESİNİ TAŞIYOR.
 *
 * iPhone ve Android, çekilen her fotoğrafa GPS koordinatını, çekim
 * zamanını ve cihaz modelini gömüyor. Mülk sahibi "salonun fotoğrafı"
 * gönderdiğini sanıyor; gönderdiği şey **evinin kapı önüne kadar
 * koordinatı.** O dosya sunucuya girdiği an KVKK sorumluluğu doğuyor ve
 * dosya bir ilan sayfasına çıkarsa adres herkese açılıyor.
 *
 * ⚠️ TÜREVLERİN TEMİZ OLMASI YETMEZ — ÖLÇÜLDÜ.
 *
 * `sharp` yeniden boyutlandırırken metadata'yı düşürüyor, yani Payload'ın
 * ürettiği `kucuk/orta/buyuk/paylasim` türevleri EXIF'siz. Ama Payload
 * **orijinal dosyayı yüklendiği gibi diske yazıyor** ve orijinal,
 * türevlerle aynı adres uzayından servis ediliyor. Yani hiçbir şey
 * yapmazsak GPS orijinalde hayatta kalır ve indirilebilir olur.
 *
 * Bu yüzden temizlik orijinali de kapsamak zorunda: dosya ÇÖZÜLÜP BAŞTAN
 * YAZILIYOR. Yan faydası büyük — yeniden kodlama, görselin başına
 * eklenmiş bir arşivi ya da betiği (poliglot dosya) de çöpe atıyor:
 * çıktıda yalnızca piksellerden yeniden üretilen baytlar var.
 *
 * ⚠️ `withMetadata()` ÇAĞRILMIYOR VE ÇAĞRILMAMALI. O çağrı tam tersini
 * yapıyor: metadata'yı çıktıya geri yazıyor. Bir gün "renk profili
 * korunsun" diye eklenirse GPS de onunla birlikte geri gelir.
 *
 * ⚠️ YÖNLENDİRME KORUNUYOR (`rotate()`). EXIF'in `Orientation` alanı
 * silindiğinde yan çekilmiş fotoğraflar yatık görünür. `rotate()`
 * argümansız çağrıldığında EXIF'teki yönü OKUYUP piksellere uyguluyor;
 * yani bilgi metadata'dan piksele taşınıyor, sonra metadata atılıyor.
 * Bu olmadan temizlik, çalışan bir özelliği bozardı.
 * ─────────────────────────────────────────────────────────────────────────
 */

/** Temizlikten çıkan sonuç. */
export interface TemizSonuc {
  veri: Buffer
  /** Çıktının gerçek türü — HEIC dışı girdilerde girdiyle aynı. */
  mimetype: TanınanTur
  /** Panelde ve günlükte görünecek kısa not. */
  not: string
}

export type TemizlikHatasi = { hata: string }

/**
 * Azami piksel sayısı — çözülmeden önce.
 *
 * ⚠️ "DECOMPRESSION BOMB" KORUMASI. 8 MB'lık bir PNG, 30.000 × 30.000
 * piksele açılabiliyor: 3,6 GB ham bellek. Dosya boyutu sınırı bunu
 * yakalamıyor çünkü sıkıştırılmış boyut küçük. Canlı sitenin 3,3 GB
 * RAM'ini paylaşan bir makinede bu, tek bir yüklemeyle siteyi düşürmek
 * demek.
 *
 * ⚠️ 50 MP seçildi: bugünün en yüksek çözünürlüklü telefon kamerası
 * (~200 MP "pixel-binned" çıktı ~12–50 MP arası kaydediyor) rahat
 * sığıyor, bomba sığmıyor.
 */
export const AZAMI_PIKSEL = 50_000_000

/** Uzun kenar üst sınırı — ilan fotoğrafı için fazlası işe yaramıyor. */
export const AZAMI_KENAR = 2560

export async function gorseliTemizle(
  veri: Buffer,
  /** ⚠️ Yalnızca GÜNLÜK için; karar bu değere göre verilmiyor. */
  beyanEdilenTur?: string,
): Promise<TemizSonuc | TemizlikHatasi> {
  /**
   * ⚠️ TÜR BEYANA DEĞİL İÇERİĞE GÖRE. `beyanEdilenTur` imzaya
   * UYMUYORSA bu bir hatadır ve günlüğe yazılıyor: istemci ya yanılıyor
   * ya yalan söylüyor, ikisi de bilinmeye değer.
   */
  const tur = imzadanTur(veri)
  if (!kabulEdilirMi(tur)) {
    return { hata: `Kabul edilmeyen tür: ${tur ?? 'tanınmadı'} (beyan: ${beyanEdilenTur ?? '—'})` }
  }

  try {
    /**
     * ⚠️ `limitInputPixels` SHARP'IN KENDİ KAPISI ve açıkça veriliyor.
     * Varsayılanı 268 MP; bizim istediğimiz sınır daha dar ve niyetin
     * kodda görünmesi gerekiyor.
     *
     * ⚠️ `failOn: 'error'` — bozuk dosya sessizce yarım çözülmesin.
     */
    const boru = sharp(veri, { limitInputPixels: AZAMI_PIKSEL, failOn: 'error' })
    const bilgi = await boru.metadata()

    const genislik = bilgi.width ?? 0
    const yukseklik = bilgi.height ?? 0
    if (genislik === 0 || yukseklik === 0) {
      return { hata: 'Görselin boyutu okunamadı.' }
    }
    if (genislik * yukseklik > AZAMI_PIKSEL) {
      return { hata: 'Görselin çözünürlüğü çok yüksek.' }
    }

    const gpsVardi = bilgi.exif !== undefined || bilgi.xmp !== undefined || bilgi.iptc !== undefined

    /**
     * ⚠️ ÇIKTI DAİMA JPEG — tek biçim, tek kod yolu.
     *
     * Girdinin biçimini korumak cazipti ("PNG geldiyse PNG kalsın") ama
     * karşılığı dört ayrı kodlayıcı dalı ve her birinde ayrıca
     * "metadata gerçekten gitti mi" sorusu olurdu. İlan fotoğrafı için
     * JPEG zaten doğru biçim; şeffaflık gerektiren bir durum yok.
     *
     * ⚠️ Kalite 82: gözle ayırt edilemeyen eşik. `mozjpeg` daha küçük
     * dosya veriyor ve `sharp` içinde zaten var.
     */
    const cikti = await boru
      // Yön bilgisini metadata'dan piksele taşı, sonra metadata'yı at.
      .rotate()
      .resize({
        width: AZAMI_KENAR,
        height: AZAMI_KENAR,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer()

    const notlar = [`${genislik}×${yukseklik} → yeniden kodlandı (JPEG)`]
    if (gpsVardi) notlar.push('EXIF/XMP/IPTC temizlendi')
    if (tur !== 'image/jpeg') notlar.push(`${tur} → image/jpeg`)

    return { veri: cikti, mimetype: 'image/jpeg', not: notlar.join(' · ') }
  } catch (hata) {
    /**
     * ⚠️ HATA MESAJI KULLANICIYA GİTMİYOR, ÇAĞIRANA DÖNÜYOR. `sharp`
     * mesajları dosya yolu ve kütüphane sürümü içerebiliyor; çağıran
     * bunu günlüğe yazıp kullanıcıya kendi cümlesini gösteriyor.
     */
    return { hata: hata instanceof Error ? hata.message : 'Görsel işlenemedi.' }
  }
}

/**
 * Temizliğin GERÇEKTEN çalıştığını doğrular — testler için.
 *
 * ⚠️ Üretim yolunda çağrılmıyor. "EXIF temizlendi" iddiası ancak
 * çıktının metadata'sı okunup boş bulunduğunda kanıtlanır; bunu test
 * içinde yapmak, iddiayı yoruma değil ölçüme bağlıyor.
 */
export async function metadataOku(
  veri: Buffer,
): Promise<{ exif: boolean; xmp: boolean; iptc: boolean; genislik: number; yukseklik: number }> {
  const bilgi = await sharp(veri).metadata()
  return {
    exif: bilgi.exif !== undefined,
    xmp: bilgi.xmp !== undefined,
    iptc: bilgi.iptc !== undefined,
    genislik: bilgi.width ?? 0,
    yukseklik: bilgi.height ?? 0,
  }
}
