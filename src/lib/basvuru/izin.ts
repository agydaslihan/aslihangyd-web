import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'

/**
 * Yükleme izni — "Turnstile geçmeden yükleme başlamasın" kuralının taşıyıcısı.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ NEDEN BİR BİLET GEREKİYOR: TURNSTILE JETONU TEK KULLANIMLIK.
 *
 * Şartname "Turnstile doğrulaması BAŞARILI olmadan yükleme başlamasın"
 * diyor. Düz çözüm her yükleme isteğine Turnstile jetonu koymaktı — ve
 * ÇALIŞMAZ: Cloudflare jetonu bir kez doğruluyor, ikinci çağrıda
 * `timeout-or-duplicate` dönüyor. On fotoğraflı bir yüklemede birincisi
 * geçer, dokuzu reddedilirdi.
 *
 * İkinci seçenek on dosyayı tek istekte formla göndermekti. O da yanlış:
 * 10 × 8 MB = 80 MB tek gövde, Next sunucu eyleminin varsayılan sınırı
 * 1 MB ve canlı siteyle aynı 3,3 GB'ı paylaşan makinede tek istekte 80 MB
 * tamponlamak ölçmeye değmeyecek bir risk.
 *
 * ⚠️ SEÇİLEN AKIŞ — ve sırası bir dönüşüm kararı:
 *
 *   1. Form gönderilir  → Turnstile BİR KEZ doğrulanır → başvuru KAYDEDİLİR
 *   2. Sunucu, o başvuruya bağlı imzalı bir bilet döner
 *   3. Fotoğraflar tek tek, bileti göstererek yüklenir
 *
 * Yani fotoğraf yükleme başvurunun ÖNÜNDE değil ARKASINDA. Bir fotoğraf
 * yüklenemezse başvuru yine kayıtlı ve mülk sahibine ulaşılabilir —
 * fotoğraf bir ek, hiçbir zaman bir kapı.
 *
 * ⚠️ BİLET BİR OTURUM DEĞİL. Sunucuda hiçbir durum tutulmuyor: bilet
 * kendi kendini doğruluyor (HMAC). Oturum tablosu açmak, anonim
 * ziyaretçi için sunucuda yazılabilir bir durum açmak demekti.
 *
 * ⚠️ SIZDIRILMIŞ BİR BİLETİN ZARARI SINIRLI VE ÖLÇÜLÜ: yalnızca o tek
 * başvuruya, yalnızca süresi boyunca, yalnızca sayı ve bayt
 * bütçesi kadar dosya eklenebilir. Bütçe veritabanından sayılıyor, bilete
 * yazılmıyor — bilete yazılan bir sayaç istemcide tutulurdu.
 * ─────────────────────────────────────────────────────────────────────────
 */

/** Biletin geçerlilik süresi. */
export const IZIN_SURESI_MS = 30 * 60_000

/** Bir başvuruya eklenebilecek azami fotoğraf. */
export const AZAMI_FOTOGRAF = 10

/** Dosya başına üst sınır. */
export const AZAMI_DOSYA_BAYT = 8 * 1024 * 1024

/**
 * Bir başvurunun toplam fotoğraf bütçesi.
 *
 * ⚠️ DOSYA BAŞINA SINIR TEK BAŞINA YETMİYOR: 10 × 8 MB = 80 MB ve bu,
 * tek bir başvuru için diske yazılacak miktar. Toplam sınır, sayı
 * sınırının çarpımından DAHA DAR seçildi; pratikte 10 telefon fotoğrafı
 * 30 MB'ı geçmiyor.
 */
export const AZAMI_TOPLAM_BAYT = 40 * 1024 * 1024

export interface IzinIcerigi {
  /** Biletin bağlı olduğu başvuru. */
  basvuruId: number
  /** Her bilete özgü — günlükte yüklemeleri eşleştirmek için. */
  oturum: string
  /** Geçerlilik bitişi (epoch ms). */
  bitis: number
}

export type IzinSonucu =
  | { gecerli: true; icerik: IzinIcerigi }
  | { gecerli: false; sebep: 'bicim' | 'imza' | 'suresi_doldu' }

function govdeyiKodla(icerik: IzinIcerigi): string {
  return Buffer.from(JSON.stringify(icerik), 'utf8').toString('base64url')
}

function imzala(govde: string, sir: string): string {
  return createHmac('sha256', sir).update(govde).digest('base64url')
}

/**
 * Bilet üretir.
 *
 * ⚠️ `sir` ÇAĞIRANDAN GELİYOR, bu modül `process.env` OKUMUYOR. Sebebi
 * test edilebilirlik: imza kuralı sırrı bilmeden sınanabilmeli. Üretimde
 * `PAYLOAD_SECRET` geçiliyor (`eylemler.ts`).
 */
export function izinUret(
  basvuruId: number,
  sir: string,
  simdi: number = Date.now(),
): { bilet: string; icerik: IzinIcerigi } {
  const icerik: IzinIcerigi = {
    basvuruId,
    oturum: randomUUID(),
    bitis: simdi + IZIN_SURESI_MS,
  }
  const govde = govdeyiKodla(icerik)
  return { bilet: `${govde}.${imzala(govde, sir)}`, icerik }
}

/**
 * Bileti doğrular.
 *
 * ⚠️ İMZA KARŞILAŞTIRMASI `timingSafeEqual` İLE. Düz `===`
 * karşılaştırması ilk farklı baytta duruyor ve geçen süre, kaç baytın
 * doğru tahmin edildiğini sızdırıyor; yeterince denemeyle imza bayt bayt
 * bulunabiliyor. Uzunluk farkı önce kontrol ediliyor çünkü
 * `timingSafeEqual` farklı uzunlukta tampon kabul etmiyor.
 *
 * ⚠️ SIRA ÖNEMLİ: İMZA, SONRA SÜRE. Tersi olsaydı, süresi geçmiş bir
 * biletin imzası hiç doğrulanmadan "süresi doldu" cevabı dönerdi ve
 * saldırgan uydurma biletlerle de aynı cevabı alıp imza kontrolünün
 * varlığını sorgulardı. Önemsiz bir sızıntı, ama sıra bedava.
 */
export function izinDogrula(bilet: string, sir: string, simdi: number = Date.now()): IzinSonucu {
  const parcalar = bilet.split('.')
  if (parcalar.length !== 2) return { gecerli: false, sebep: 'bicim' }

  const [govde, imza] = parcalar as [string, string]
  if (govde === '' || imza === '') return { gecerli: false, sebep: 'bicim' }

  const beklenen = imzala(govde, sir)
  const a = Buffer.from(imza)
  const b = Buffer.from(beklenen)
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { gecerli: false, sebep: 'imza' }
  }

  let icerik: unknown
  try {
    icerik = JSON.parse(Buffer.from(govde, 'base64url').toString('utf8'))
  } catch {
    return { gecerli: false, sebep: 'bicim' }
  }

  if (
    typeof icerik !== 'object' ||
    icerik === null ||
    typeof (icerik as IzinIcerigi).basvuruId !== 'number' ||
    typeof (icerik as IzinIcerigi).oturum !== 'string' ||
    typeof (icerik as IzinIcerigi).bitis !== 'number'
  ) {
    return { gecerli: false, sebep: 'bicim' }
  }

  const cozulmus = icerik as IzinIcerigi
  if (cozulmus.bitis <= simdi) return { gecerli: false, sebep: 'suresi_doldu' }

  return { gecerli: true, icerik: cozulmus }
}

/**
 * Dosya adını güvenli hâle getirir.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ AD KORUNMUYOR, ATILIYOR — şartnamenin "rastgele ad verilsin" şartı.
 *
 * Yüklenen ad üç ayrı risk taşıyor:
 *   · yol geçişi (`../../etc/...`),
 *   · çift uzantı (`fotograf.jpg.php`),
 *   · kişisel veri (`ahmet-yilmaz-evi-ada-1847.jpg` — ad, parsel, adres).
 *
 * Üçüncüsü en sinsisi: dosya adı panelde ve URL'de görünüyor, yani
 * "fotoğrafın adı" diye düşünülen şey aslında yayınlanan bir metin.
 *
 * ⚠️ ORİJİNAL AD TAMAMEN KAYBOLMUYOR: kayıtta ayrı bir alanda, yalnızca
 * panelde görünecek biçimde duruyor (`gonderilenAd`). Mülk sahibi
 * "mutfak.jpg gönderdim" dediğinde eşleştirilebilmeli.
 * ─────────────────────────────────────────────────────────────────────────
 */
export function guvenliDosyaAdi(oturum: string, sira: number): string {
  // ⚠️ Uzantı DAİMA .jpg: temizlik çıktısı daima JPEG (`exif.ts`).
  const temizOturum = oturum.replace(/[^a-f0-9-]/gi, '').slice(0, 36)
  return `basvuru-${temizOturum}-${String(sira).padStart(2, '0')}.jpg`
}

/**
 * Gönderilen adı panelde göstermek için kısaltır.
 *
 * ⚠️ Serbest metin: yol ayırıcıları ve kontrol karakterleri atılıyor,
 * uzunluk kırpılıyor. Panelde `<td>` içinde basılıyor — React kaçışı
 * zaten var; buradaki temizlik kaydın kendisini okunur tutmak için.
 */
export function gonderilenAdiTemizle(ham: unknown): string {
  if (typeof ham !== 'string') return ''
  return ham
    .replace(/[/\\]/g, ' ')
    .replace(/[\p{C}]/gu, '')
    .trim()
    .slice(0, 120)
}
