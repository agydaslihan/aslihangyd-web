import { ARACLAR } from '@/lib/araclar'
import { BOLUMLER, type BolumAnahtari } from '@/lib/siteBolumleri'

/**
 * Üst menü yapısı — mega menüler dahil.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ NEDEN `site.ts` DEĞİL DE AYRI DOSYA
 *
 * `ANA_GEZINME` düz bir sayfa listesi ve altbilgi, site haritası, mobil
 * menü hepsi onu kullanıyor. Mega menü ise bambaşka bir şey: iki seviyeli,
 * açıklamalı ve bazı öğeleri site bölümü anahtarına bağlı. İkisini aynı
 * yapıya sıkıştırmak, düz listeyi kullanan dört yeri de karmaşıklaştırırdı.
 *
 * ⚠️ KAPALI BÖLÜME BAĞLANTI VERİLMEZ.
 *
 * `/endeks` veri eşikleri sağlanana kadar `notFound()` dönüyor (tasarım
 * gereği — CLAUDE.md 6c). Şartname "Endeks"i üst menüye koyuyor ama kapalı
 * bir sayfaya menüden bağlantı vermek ziyaretçiyi 404'e göndermek olurdu.
 * Bu yüzden bölüm anahtarı taşıyan öğeler yalnızca bölüm AÇIKKEN görünür;
 * karar sunucuda veriliyor ve menüye hazır iniyor.
 * ─────────────────────────────────────────────────────────────────────────
 */

/**
 * Bir adresin hangi site bölümü tarafından kapatılabildiğini bulur.
 *
 * ⚠️ `rotalar` kullanılıyor, `adres` DEĞİL. İkisi farklı şeyler:
 * `rotalar` bölüm kapalıyken 404 dönen yolları listeler; `adres` yalnızca
 * "bu özellik nerede yaşıyor" der. Örneğin `ai_arama` bölümünün adresi
 * `/portfoy` ama `rotalar` boş — kapatıldığında sayfa değil yalnızca
 * arama kutusu kayboluyor. `adres`e bakan bir eşleme, Portföy'ü kapalı
 * sanıp menüden düşürürdü.
 */
function bolumAnahtariniBul(adres: string): BolumAnahtari | undefined {
  const yol = adres.split('?')[0] ?? adres
  return BOLUMLER.find((bolum) => bolum.rotalar.includes(yol))?.anahtar
}

export interface MegaOge {
  ad: string
  adres: string
  /** Mega menüde adın altında görünen tek satır. */
  aciklama: string
  /** Doluysa bu öğe yalnızca ilgili site bölümü açıkken görünür. */
  bolum?: BolumAnahtari
}

export interface UstMenuOgesi {
  /**
   * Sıralamada kullanılan kalıcı kimlik.
   *
   * ⚠️ ADRESE ya da ADA BAĞLANMAZ. Panelde kaydedilen sıra bu anahtarları
   * saklıyor; "Hakkımızda"nın adı değiştiğinde ya da `/portfoy` başka bir
   * adrese taşındığında Aslıhan'ın kurduğu sıra bozulmamalı.
   */
  anahtar: string
  ad: string
  adres: string
  /** Doluysa üzerine gelince mega menü açılır. */
  mega?: readonly MegaOge[]
  /** Doluysa bu öğe yalnızca ilgili site bölümü açıkken görünür. */
  bolum?: BolumAnahtari
}

/**
 * Portföy mega menüsü.
 *
 * Şartname dört giriş istiyor: Satılık / Kiralık / Ticari / Gizli Portföy.
 * İlk ikisi `/portfoy` üzerinde filtre; ikisi ayrı sayfa ve ikisi de site
 * bölümü anahtarına bağlı.
 *
 * ⚠️ Filtre adresleri listeleme sayfasının okuduğu parametrelerle birebir
 * aynı olmalı; farklı yazılırsa menü sessizce filtresiz sayfaya götürür.
 */
const PORTFOY_MEGA: readonly MegaOge[] = [
  {
    ad: 'Satılık',
    adres: '/portfoy?tip=satilik',
    aciklama: 'Yatırım ve oturum için satılık portföy',
  },
  {
    ad: 'Kiralık',
    adres: '/portfoy?tip=kiralik',
    aciklama: 'Kiralık konut ve işyeri',
  },
  {
    ad: 'Ticari',
    adres: '/ticari',
    aciklama: 'Dükkân, ofis, depo ve arsa',
    bolum: 'ticari',
  },
  {
    ad: 'Gizli Portföy',
    adres: '/gizli-portfoy',
    aciklama: 'Yayınlanmayan taşınmazlar — erişim talebiyle',
    bolum: 'gizli_portfoy',
  },
  {
    /**
     * ─────────────────────────────────────────────────────────────────────
     * ⚠️ ÜST MENÜYE DEĞİL BU MEGA MENÜYE EKLENDİ — iki gerekçe.
     *
     * 1. Üst menü sekiz başlık taşıyor; dokuzuncusu masaüstünde sığmıyor
     *    ve mobilde listeyi uzatıyor. Bu depoda aynı karar bir kez daha
     *    verilmiş: "Değerleme menüden çıktı… iki kez listelemek butonun
     *    vurgusunu düşürürdü."
     * 2. Anlamsal yeri burası: bölümün adı Portföy, yapılan iş portföye
     *    EKLEMEK. Mülk sahibi portföye bakarken "benim evim de burada
     *    olabilir" diye düşünüyor — bağlantının bulunacağı yer orası.
     *
     * ⚠️ Başlıktaki altın CTA'ya DOKUNULMADI. İkinci bir dolu adaçayı
     * buton, birincinin vurgusunu yarıya indirirdi.
     * ─────────────────────────────────────────────────────────────────────
     */
    ad: 'Mülkünüzü portföye ekleyin',
    adres: '/portfoye-ekle',
    aciklama: 'Satmak ya da kiraya vermek istediğiniz taşınmazı bize sunun',
    bolum: 'portfoye_ekle',
  },
]

/**
 * Araçlar mega menüsü.
 *
 * ⚠️ Hesaplayıcılar `ARACLAR` listesinden TÜRETİLİYOR, elle yazılmıyor.
 * İki yerde ayrı yazılsaydı yeni bir hesaplayıcı eklendiğinde menüye
 * konmayı unutmak kaçınılmazdı — ve kimse fark etmezdi.
 */
const ARACLAR_MEGA: readonly MegaOge[] = [
  ...ARACLAR.map((arac) => ({
    ad: arac.kisaAd,
    adres: arac.adres,
    // Mega menüde uzun açıklama satırı kırıyor; ilk cümle yeter.
    aciklama: arac.aciklama.split('. ')[0] ?? arac.aciklama,
    // ⚠️ Anahtar ELLE YAZILMIYOR, rotalardan bulunuyor. Yatırım
    // simülatörü bir bölüm anahtarına bağlı ve elle yazıldığında tam
    // olarak o atlanmıştı — menü kapalı bölümün 404'üne bağlanıyordu.
    bolum: bolumAnahtariniBul(arac.adres),
  })),
  {
    ad: 'Mahalle eşleştirme testi',
    adres: '/mahalle-testi',
    aciklama: 'Önceliklerinize en uygun mahalleyi bulun',
    bolum: 'mahalle_testi',
  },
  {
    ad: 'Bölge radarı',
    adres: '/bolge-radari',
    aciklama: 'Mahalle medyanına göre sinyaller',
    bolum: 'bolge_radari',
  },
]

/**
 * Üst menü — şartname §4'teki sıra.
 *
 * "Değerleme" menüden çıktı: artık sağdaki dolu adaçayı butonu
 * ("Değerleme isteyin") aynı sayfaya götürüyor ve iki kez listelemek
 * butonun vurgusunu düşürürdü.
 */
export const UST_MENU_YAPISI: readonly UstMenuOgesi[] = [
  { anahtar: 'portfoy', ad: 'Portföy', adres: '/portfoy', mega: PORTFOY_MEGA },
  { anahtar: 'mahalleler', ad: 'Mahalleler', adres: '/mahalleler' },
  { anahtar: 'harita', ad: 'Harita', adres: '/harita', bolum: 'harita' },
  { anahtar: 'araclar', ad: 'Araçlar', adres: '/araclar', mega: ARACLAR_MEGA },
  { anahtar: 'endeks', ad: 'Endeks', adres: '/endeks', bolum: 'endeks' },
  { anahtar: 'hakkimizda', ad: 'Hakkımızda', adres: '/hakkimizda' },
  { anahtar: 'danisman_ol', ad: 'Danışman Ol', adres: '/danisman-ol', bolum: 'danisman_ol' },
  { anahtar: 'iletisim', ad: 'İletişim', adres: '/iletisim' },
]

/** Panelin sıralama listesinde gösterilecek seçenekler. */
export const MENU_SIRA_SECENEKLERI = UST_MENU_YAPISI.map((oge) => ({
  value: oge.anahtar,
  label: oge.ad,
}))

/** Kod sırası — panel hiç ayarlanmamışsa bu geçerli. */
export const VARSAYILAN_MENU_SIRASI: readonly string[] = UST_MENU_YAPISI.map((oge) => oge.anahtar)

/**
 * Sağdaki dolu eylem — şartnamedeki iki adaçayı eyleminden biri.
 *
 * ⚠️ Bu artık TEK KAYNAK DEĞİL, YEDEK. Asıl metin "Marka ve Görünüm"
 * globalinde; burası yalnızca o boş bırakıldığında devreye giriyor.
 * Kodda kalması bilinçli: veritabanı okunamasa da başlıktaki eylem
 * görünür kalmalı.
 */
export const BASLIK_EYLEMI = { ad: 'Değerleme isteyin', adres: '/degerleme' } as const

/**
 * Endeks üst menüde görünmeli mi?
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ İKİ KAPI BİRLİKTE ÇALIŞIR — biri tek başına yetmez.
 *
 *  1. `bolumAcik`  — Aslıhan'ın SiteSections anahtarı
 *  2. `sayfaAcik`  — veri eşikleri (`endeksSayfasiAcikMi`): katman başına
 *                    en az 8 gözlem, en az 6 ay geçmiş (CLAUDE.md 6c)
 *
 * Yalnızca bölüm anahtarına bakılsaydı menü 404'e bağlanırdı; bu tam olarak
 * bir kez oldu ve duman testinde yakalandı. Yalnızca eşiğe bakılsaydı
 * Aslıhan'ın "henüz yayınlamayalım" kararı yok sayılırdı.
 *
 * ⚠️ Eşik sağlandığı anda menü KENDİLİĞİNDEN görünür; elle açılacak
 * ikinci bir yer yok. Unutulacak bir adım bırakmamak bilinçli.
 * ─────────────────────────────────────────────────────────────────────────
 */
export function endeksMenudeGorunurMu(bolumAcik: boolean, sayfaAcik: boolean): boolean {
  return bolumAcik && sayfaAcik
}

/**
 * Kapalı bölümlerin öğelerini düşürür.
 *
 * Sunucuda çağrılır; istemci menüsü hazır listeyi alır. Bölüm durumunu
 * istemcide çözmek, kapalı bir bağlantının bir kare boyunca görünmesi
 * demekti.
 */
/**
 * Panelde kurulan sıraya göre menüyü dizer.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ SIRA LİSTESİ MENÜYÜ TANIMLAMAZ, YALNIZCA DİZER.
 *
 * Bu ayrım kritik: menünün NE İÇERDİĞİ koddan, HANGİ SIRADA olduğu
 * panelden geliyor. Panel içeriği de tanımlasaydı, kayıtta unutulan bir
 * satır sayfayı menüden düşürürdü ve sebebi hiçbir yerde görünmezdi.
 *
 * Bunun üç somut karşılığı var:
 *
 *  1. Listede OLMAYAN öğe kaybolmaz — sona eklenir. Koda yeni bir menü
 *     girişi geldiğinde (ya da Aslıhan bir satırı silmiş olduğunda) sayfa
 *     menüden düşmez; görünür ve yeri panelden düzeltilebilir.
 *  2. Listedeki TANINMAYAN anahtar yok sayılır. Kaldırılmış bir menü
 *     girişinin kaydı, menüye boş bir öğe basmamalı.
 *  3. TEKRAR EDEN anahtarın ilki geçerli. Aynı sayfa menüde iki kez
 *     görünemez.
 * ─────────────────────────────────────────────────────────────────────────
 */
export function menuyuSirala(
  ogeler: readonly UstMenuOgesi[],
  sira: readonly string[],
): UstMenuOgesi[] {
  const kalan = new Map(ogeler.map((oge) => [oge.anahtar, oge]))
  const dizili: UstMenuOgesi[] = []

  for (const anahtar of sira) {
    const oge = kalan.get(anahtar)
    // Tanınmayan anahtar atlanır; tekrar eden anahtar ikinci kez gelmez
    // (ilk alışta haritadan siliniyor).
    if (oge === undefined) continue
    kalan.delete(anahtar)
    dizili.push(oge)
  }

  // Listede adı geçmeyenler kod sırasını koruyarak sona iner.
  for (const oge of ogeler) {
    if (kalan.has(oge.anahtar)) dizili.push(oge)
  }

  return dizili
}

export function menuyuSuz(
  yapi: readonly UstMenuOgesi[],
  acikBolumler: ReadonlySet<string>,
): UstMenuOgesi[] {
  return yapi
    .filter((oge) => oge.bolum === undefined || acikBolumler.has(oge.bolum))
    .map((oge) => ({
      ...oge,
      mega: oge.mega?.filter((alt) => alt.bolum === undefined || acikBolumler.has(alt.bolum)),
    }))
}
