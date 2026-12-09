/**
 * Dosya türünü İÇERİKTEN tanır — uzantıdan ve istemcinin beyanından değil.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ NEDEN VAR: `file.type` VE UZANTI İKİSİ DE İSTEMCİDEN GELİYOR.
 *
 * Tarayıcı bir dosyayı yüklerken MIME türünü kendisi yazıyor ve o alan
 * tamamen serbest: `curl -F "dosya=@kabuk.php;type=image/jpeg"` bir satır.
 * Uzantı da aynı derecede güvenilmez. Yani "yalnızca jpeg/png/webp kabul
 * ediyoruz" cümlesi, beyana bakan bir süzgeçle yazıldığında HİÇBİR ŞEY
 * söylemiyor.
 *
 * Bu dosya yalnızca baytlara bakıyor. Bayt kalıbı yalan söyleyemez: dosya
 * gerçekten JPEG ise `FF D8 FF` ile başlar, değilse başlamaz.
 *
 * ⚠️ TANIMAYINCA REDDEDİYOR, GEÇİRMİYOR. `null` dönen her dosya
 * reddedilecek. "Bilmiyorum, muhtemelen görseldir" varsayımı, bu
 * süzgecin var olma sebebini ortadan kaldırır.
 *
 * ⚠️ BU DOSYADA SHARP YOK. Saf bayt karşılaştırması: birim testi
 * milisaniyeler içinde koşuyor ve kural kütüphane sürümünden bağımsız.
 * ─────────────────────────────────────────────────────────────────────────
 */

/**
 * Tanınan türler — kabul edilenler ve edilmeyenler birlikte.
 *
 * ⚠️ REDDEDİLENLER DE TANINIYOR, VE BU BİLİNÇLİ. "Bu bir SVG, kabul
 * etmiyoruz" demek ile "ne olduğunu anlamadım" demek kullanıcı için çok
 * farklı iki cümle. İkincisini gördüğünde insan dosyayı tekrar tekrar
 * gönderiyor; birincisinde ne yapacağını biliyor.
 */
export type TanınanTur =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'image/avif'
  | 'image/gif'
  | 'image/heic'
  | 'image/svg+xml'
  | 'application/pdf'
  | 'application/zip'
  | 'text/html'
  | 'application/octet-stream'

/** Kaç baytın okunması yeterli — en uzun kalıp 12 bayt. */
export const IMZA_BAYTI = 32

function esler(veri: Uint8Array, konum: number, baytlar: readonly number[]): boolean {
  if (veri.length < konum + baytlar.length) return false
  return baytlar.every((bayt, sira) => veri[konum + sira] === bayt)
}

/** ASCII dizgesini konumda arar. */
function metinEsler(veri: Uint8Array, konum: number, metin: string): boolean {
  return esler(
    veri,
    konum,
    [...metin].map((karakter) => karakter.charCodeAt(0)),
  )
}

/**
 * HEIF kapsayıcısının markası — `ftyp` kutusundan sonraki dört karakter.
 *
 * ⚠️ HEIC VE AVIF AYNI KAPSAYICIYI KULLANIYOR, FARKLI KODEK. Ayrım
 * burada yapılmak zorunda çünkü sonucu çok farklı: AVIF'i çözebiliyoruz,
 * HEIC'i ÇÖZEMİYORUZ (gerekçe `exif.ts` içinde). İkisini tek türe
 * indirgemek, çözülemeyen bir dosyayı kabul edilmiş saymak olurdu.
 */
const AVIF_MARKALARI = ['avif', 'avis']
const HEIC_MARKALARI = [
  'heic',
  'heix',
  'hevc',
  'hevx',
  'heim',
  'heis',
  'hevm',
  'hevs',
  'mif1',
  'msf1',
]

export function imzadanTur(veri: Uint8Array): TanınanTur | null {
  if (veri.length < 4) return null

  // JPEG — `FF D8 FF`
  if (esler(veri, 0, [0xff, 0xd8, 0xff])) return 'image/jpeg'

  // PNG — `89 "PNG" 0D 0A 1A 0A`
  if (esler(veri, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png'

  // GIF — `GIF8`
  if (metinEsler(veri, 0, 'GIF8')) return 'image/gif'

  // WebP — `RIFF` … `WEBP`
  if (metinEsler(veri, 0, 'RIFF') && metinEsler(veri, 8, 'WEBP')) return 'image/webp'

  // HEIF kapsayıcısı — bayt 4–7 `ftyp`, marka 8–11
  if (metinEsler(veri, 4, 'ftyp')) {
    const marka = String.fromCharCode(...veri.slice(8, 12))
    if (AVIF_MARKALARI.includes(marka)) return 'image/avif'
    if (HEIC_MARKALARI.includes(marka)) return 'image/heic'
    // Bilinmeyen marka: kapsayıcıyı tanıdık ama içeriği değil.
    return 'application/octet-stream'
  }

  // PDF — `%PDF`
  if (metinEsler(veri, 0, '%PDF')) return 'application/pdf'

  /**
   * ZIP — `PK\x03\x04`.
   *
   * ⚠️ POLİGLOT RİSKİ. Bir ZIP arşivi, başına görsel başlığı eklenerek
   * "hem görsel hem arşiv" hâline getirilebiliyor. Bu dal o dosyaları
   * yakalamıyor (başlık görsel olduğu için yukarıda eşleşirler) —
   * yakalayan şey EXIF temizliğindeki YENİDEN KODLAMA: sharp görseli
   * çözüp baştan yazdığında arşiv kısmı çöpe gidiyor.
   */
  if (esler(veri, 0, [0x50, 0x4b, 0x03, 0x04])) return 'application/zip'

  /**
   * SVG ve HTML — METİN TABANLI VE İKİSİ DE REDDEDİLİYOR.
   *
   * ⚠️ SVG bir görsel değil bir BELGEDİR: kendi adresinden açıldığında
   * tarayıcı onu XML olarak açar ve içindeki `<script>` bizim
   * kaynağımızda çalışır. Panelde yüklenen SVG'ler temizleniyor
   * (`svgTemizle.ts`) çünkü orada yükleyen kişi tanınıyor; ANONİM
   * ziyaretçiden SVG kabul etmek için hiçbir gerekçe yok.
   *
   * ⚠️ Baştaki boşluk ve BOM atlanıyor: `  <svg` da bir SVG'dir ve
   * kalıbı boşluğa duyarlı yazmak süzgeci bir boşlukla atlatılabilir
   * yapardı.
   */
  const bas = metinBasi(veri)
  if (bas.startsWith('<?xml') || bas.startsWith('<svg')) return 'image/svg+xml'
  if (bas.startsWith('<!doctype html') || bas.startsWith('<html')) return 'text/html'

  return null
}

/** Baştaki boşlukları ve BOM'u atlayıp ilk baytları küçük harfe çevirir. */
function metinBasi(veri: Uint8Array): string {
  let sira = 0
  // UTF-8 BOM
  if (esler(veri, 0, [0xef, 0xbb, 0xbf])) sira = 3
  while (sira < veri.length && (veri[sira] ?? 0) <= 0x20) sira += 1
  return String.fromCharCode(...veri.slice(sira, sira + 16)).toLowerCase()
}

/**
 * Başvuru formundan kabul edilen türler.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ HEIC LİSTEDE YOK — VE BU ŞARTNAMEDEN BİLİNÇLİ SAPMA.
 *
 * Şartname "jpeg/png/webp/heic" diyor. HEIC'i kabul edemiyoruz çünkü
 * ÇÖZEMİYORUZ: kurulu `sharp` 0.34.4 / libvips 8.17.2 ikilisinde HEIF
 * kapsayıcısının yalnızca AVIF kodeği okunabiliyor
 * (`sharp.format.heif.input.fileSuffix` → `['.avif']`). Apple'ın HEIC'i
 * HEVC kodeği kullanıyor ve libvips'te HEVC kod çözücüsü yok.
 *
 * Sonucu üç katlı: EXIF temizliği yapılamaz (çözüp yeniden kodlamak
 * gerekiyor), Payload türev boyutları üretemez, ilan sayfası görseli
 * gösteremez. Kabul edip saklamak, "GPS temizlendi" diyemeyeceğimiz bir
 * dosyayı diske yazmak olurdu — formun en riskli maddesinde tam olarak
 * kaçınmaya çalıştığımız şey.
 *
 * ⚠️ PRATİKTE KAYIP KÜÇÜK: iOS Safari `<input type="file">` ile yükleme
 * yaparken HEIC'i JPEG'e çevirip gönderiyor. Yine de reddedilen dosya
 * için mesaj NE YAPACAĞINI söylüyor — sessiz bir hata değil.
 *
 * ⚠️ AVIF LİSTEDE VAR çünkü çözülebiliyor; GIF yok çünkü ilan
 * fotoğrafı olarak bir anlamı yok ve hareketli GIF'in ilk karesini
 * kaydetmek kullanıcının beklediği şey değil.
 * ─────────────────────────────────────────────────────────────────────────
 */
export const KABUL_EDILEN_TURLER: readonly TanınanTur[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]

export function kabulEdilirMi(tur: TanınanTur | null): boolean {
  return tur !== null && KABUL_EDILEN_TURLER.includes(tur)
}

/**
 * Reddedilen tür için kullanıcıya gösterilecek cümle.
 *
 * ⚠️ HER DAL NE YAPILACAĞINI SÖYLÜYOR. "Desteklenmeyen dosya türü"
 * cümlesi teknik olarak doğru ve pratik olarak işe yaramaz: insan aynı
 * dosyayı tekrar gönderir.
 */
export function redGerekcesi(tur: TanınanTur | null): string {
  switch (tur) {
    case 'image/heic':
      return (
        'Bu bir iPhone HEIC fotoğrafı ve sunucumuz onu açamıyor. Telefonunuzda ' +
        'Ayarlar → Kamera → Biçimler → "En Uyumlu" seçerseniz fotoğraflar JPEG ' +
        'olarak kaydedilir; mevcut fotoğrafı paylaşırken de "JPEG\'e dönüştür" ' +
        'seçeneğini kullanabilirsiniz.'
      )
    case 'image/svg+xml':
      return 'SVG dosyaları kabul edilmiyor. Fotoğraf olarak JPEG, PNG veya WebP gönderin.'
    case 'image/gif':
      return 'GIF kabul edilmiyor. Fotoğraf olarak JPEG, PNG veya WebP gönderin.'
    case 'application/pdf':
      return 'Bu bir PDF. Fotoğraf bekliyoruz — JPEG, PNG veya WebP.'
    case 'text/html':
    case 'application/zip':
    case 'application/octet-stream':
      return 'Bu dosya bir fotoğraf değil. JPEG, PNG veya WebP gönderin.'
    case null:
      return (
        'Dosyanın türü anlaşılamadı. Fotoğrafı JPEG, PNG veya WebP olarak ' +
        'kaydedip tekrar deneyin.'
      )
    default:
      return 'Bu dosya türü kabul edilmiyor. JPEG, PNG veya WebP gönderin.'
  }
}
