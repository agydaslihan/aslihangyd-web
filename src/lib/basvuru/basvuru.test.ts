import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import {
  AZAMI_DOSYA_BAYT,
  AZAMI_FOTOGRAF,
  AZAMI_TOPLAM_BAYT,
  IZIN_SURESI_MS,
  gonderilenAdiTemizle,
  guvenliDosyaAdi,
  izinDogrula,
  izinUret,
} from './izin'
import { basvuruSemasi } from './sema'

/**
 * Portföy başvurusu — koruma katmanları ve kararlar.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ BU FORM `/iletisim`DEN DAHA HASSAS: anonim ziyaretçi sunucuya DOSYA
 * yazıyor ve kayıtta mülk sahibinin adresi duruyor. Aşağıdaki iddiaların
 * çoğu "şu YOK" biçiminde ve bilinçli — bir gün biri karantinayı
 * herkese açarsa ya da ikinci bir yayın yolu açarsa test kırılır ve
 * kararın gerekçesi karşısına çıkar.
 * ─────────────────────────────────────────────────────────────────────────
 */

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const oku = (yol: string) => readFileSync(path.join(KOK, yol), 'utf8')

/** Yorumları soyar — iddialar KODA baksın, gerekçeye değil. */
function kodu(yol: string): string {
  return oku(yol)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^[ \t]*\/\/.*$/gm, '')
}

const SIR = 'test-sirri-yeterince-uzun-olmali-123456'

describe('yükleme bileti', () => {
  it('üretilen bilet doğrulanıyor ve başvuruya bağlı', () => {
    const { bilet, icerik } = izinUret(42, SIR)
    const sonuc = izinDogrula(bilet, SIR)
    expect(sonuc.gecerli).toBe(true)
    if (!sonuc.gecerli) return
    expect(sonuc.icerik.basvuruId).toBe(42)
    expect(sonuc.icerik.oturum).toBe(icerik.oturum)
  })

  it('BAŞKA BİR SIRLA imzalanan bilet reddediliyor', () => {
    const { bilet } = izinUret(42, SIR)
    const sonuc = izinDogrula(bilet, 'baska-sir-tamamen-farkli-9876543')
    expect(sonuc.gecerli).toBe(false)
    if (sonuc.gecerli) return
    expect(sonuc.sebep).toBe('imza')
  })

  it('gövdesi değiştirilen bilet reddediliyor — başka başvuruya yüklenemiyor', () => {
    /**
     * ⚠️ EN ÖNEMLİ İDDİA. İmza olmasaydı, biletin içindeki `basvuruId`
     * değiştirilerek BAŞKA BİR MÜLK SAHİBİNİN başvurusuna fotoğraf
     * yüklenebilirdi.
     */
    const { bilet } = izinUret(42, SIR)
    const [govde = '', imza = ''] = bilet.split('.')
    const cozulmus = JSON.parse(Buffer.from(govde, 'base64url').toString('utf8')) as {
      basvuruId: number
    }
    cozulmus.basvuruId = 99
    const sahteGovde = Buffer.from(JSON.stringify(cozulmus), 'utf8').toString('base64url')

    const sonuc = izinDogrula(`${sahteGovde}.${imza}`, SIR)
    expect(sonuc.gecerli).toBe(false)
  })

  it('süresi dolan bilet reddediliyor', () => {
    const { bilet } = izinUret(1, SIR, 0)
    expect(izinDogrula(bilet, SIR, IZIN_SURESI_MS - 1).gecerli).toBe(true)

    const sonrasi = izinDogrula(bilet, SIR, IZIN_SURESI_MS + 1)
    expect(sonrasi.gecerli).toBe(false)
    if (sonrasi.gecerli) return
    expect(sonrasi.sebep).toBe('suresi_doldu')
  })

  it('bozuk biçimli bilet çökmüyor, reddediyor', () => {
    for (const ham of ['', '.', 'abc', 'abc.def', 'a.b.c', '!!!.???']) {
      const sonuc = izinDogrula(ham, SIR)
      expect(sonuc.gecerli, ham).toBe(false)
    }
  })

  it('imza karşılaştırması `timingSafeEqual` kullanıyor', () => {
    /**
     * ⚠️ Düz `===` ilk farklı baytta duruyor ve geçen süre kaç baytın
     * doğru tahmin edildiğini sızdırıyor; yeterince denemeyle imza bayt
     * bayt bulunabiliyor.
     */
    const kaynak = kodu('src/lib/basvuru/izin.ts')
    expect(kaynak).toContain('timingSafeEqual')
    expect(kaynak).not.toMatch(/imza === beklenen/)
  })

  it('bilet sunucuda DURUM TUTMUYOR — kendi kendini doğruluyor', () => {
    const kaynak = kodu('src/lib/basvuru/izin.ts')
    expect(kaynak).not.toContain('getPayload')
    expect(kaynak).not.toContain('payload.create')
    // `process.env` de okumuyor: sır çağırandan geliyor (test edilebilirlik).
    expect(kaynak).not.toContain('process.env')
  })

  it('sınırlar şartnameyle aynı', () => {
    expect(AZAMI_FOTOGRAF).toBe(10)
    expect(AZAMI_DOSYA_BAYT).toBe(8 * 1024 * 1024)
    /**
     * ⚠️ Toplam sınır, sayı × dosya çarpımından DAHA DAR (80 MB değil
     * 40 MB): pratikte on telefon fotoğrafı 30 MB'ı geçmiyor ve 80 MB,
     * tek bir başvuru için diske yazılacak miktar olarak fazla.
     */
    expect(AZAMI_TOPLAM_BAYT).toBeLessThan(AZAMI_FOTOGRAF * AZAMI_DOSYA_BAYT)
  })
})

describe('dosya adı', () => {
  it('gönderilen ad ATILIYOR, rastgele ad veriliyor', () => {
    const ad = guvenliDosyaAdi('3f2b1c4d-aaaa-bbbb-cccc-1234567890ab', 3)
    expect(ad).toBe('basvuru-3f2b1c4d-aaaa-bbbb-cccc-1234567890ab-03.jpg')
  })

  it('oturum anahtarı temizleniyor — yol geçişi kurulamıyor', () => {
    /**
     * ⚠️ Oturum değeri `randomUUID` ama bu fonksiyon onu ayrıca
     * süzüyor: tek bir çağrı yerinin değişmesi, `../../` taşıyan bir
     * dosya adına yol açmamalı.
     */
    const ad = guvenliDosyaAdi('../../etc/passwd', 1)
    expect(ad).not.toContain('..')
    expect(ad).not.toContain('/')
    expect(ad.endsWith('.jpg')).toBe(true)
  })

  it('uzantı DAİMA .jpg — çift uzantı kurulamıyor', () => {
    expect(guvenliDosyaAdi('abc.php', 1).endsWith('.jpg')).toBe(true)
  })

  it('gönderilen ad panelde saklanıyor ama temizlenmiş hâlde', () => {
    /**
     * ⚠️ Ad tamamen kaybolmuyor: mülk sahibi "mutfak.jpg gönderdim"
     * dediğinde eşleştirilebilmeli. Ama yol ayırıcıları ve kontrol
     * karakterleri atılıyor.
     */
    expect(gonderilenAdiTemizle('mutfak.jpg')).toBe('mutfak.jpg')
    expect(gonderilenAdiTemizle('../../gizli/mutfak.jpg')).toBe('.. .. gizli mutfak.jpg')
    expect(gonderilenAdiTemizle('a\u0000b')).toBe('ab')
    expect(gonderilenAdiTemizle('x'.repeat(500)).length).toBe(120)
    expect(gonderilenAdiTemizle(null)).toBe('')
  })
})

describe('form şeması', () => {
  const temel = {
    islemTuru: 'satilik',
    mahalle: 'muhittin',
    mahalleDisi: '',
    adSoyad: 'Ayşe Yılmaz',
    telefon: '0532 123 45 67',
    eposta: '',
    kvkkOnay: true,
  }

  it('zorunlu üçlü yeterli', () => {
    /**
     * ⚠️ `temel` opsiyonel alanların HİÇBİRİNİ taşımıyor ve bu bilinçli:
     * şema, anahtarın hiç gönderilmemesini de kabul etmek zorunda.
     * İlk hâli etmiyordu ve kullanıcıya çevirisi olmayan bir Zod mesajı
     * ("Invalid input") gösteriyordu — bu iddia onu yakaladı.
     */
    expect(basvuruSemasi.safeParse(temel).success).toBe(true)
  })

  it('KVKK onayı olmadan GEÇMİYOR', () => {
    const sonuc = basvuruSemasi.safeParse({ ...temel, kvkkOnay: false })
    expect(sonuc.success).toBe(false)
  })

  it('iletişim olmadan GEÇMİYOR — ama biri yeterli', () => {
    expect(basvuruSemasi.safeParse({ ...temel, telefon: '', eposta: '' }).success).toBe(false)
    expect(basvuruSemasi.safeParse({ ...temel, telefon: '', eposta: 'a@ornek.com' }).success).toBe(
      true,
    )
  })

  it('mahalle iki yoldan gelebiliyor, ikisi de boşsa GEÇMİYOR', () => {
    expect(basvuruSemasi.safeParse({ ...temel, mahalle: '', mahalleDisi: '' }).success).toBe(false)
    // ⚠️ Ergene/Çerkezköy gibi komşu yerleşimler serbest metinle kabul.
    expect(
      basvuruSemasi.safeParse({ ...temel, mahalle: '', mahalleDisi: 'Velimeşe' }).success,
    ).toBe(true)
  })

  it('boş sayı alanı SIFIR OLMUYOR', () => {
    /**
     * ⚠️ `Number('')` sıfır dönüyor; doğrudan dönüştürülse "brüt m²: 0"
     * yazan bir kayıt oluşur ve panelde gerçek bir ölçüm gibi görünürdü.
     */
    const sonuc = basvuruSemasi.safeParse({ ...temel, brutM2: '', fiyatBeklentisi: '' })
    expect(sonuc.success).toBe(true)
    if (!sonuc.success) return
    expect(sonuc.data.brutM2).toBeUndefined()
    expect(sonuc.data.fiyatBeklentisi).toBeUndefined()
  })

  it('saçma büyük fiyat REDDEDİLİYOR', () => {
    // Yanlışlıkla fazla sıfır yazılan değer eşleştirme motorunu bozardı.
    expect(basvuruSemasi.safeParse({ ...temel, fiyatBeklentisi: '999999999999' }).success).toBe(
      false,
    )
  })

  it('pazarlama onayı varsayılan FALSE', () => {
    const sonuc = basvuruSemasi.safeParse(temel)
    expect(sonuc.success).toBe(true)
    if (!sonuc.success) return
    expect(sonuc.data.pazarlamaOnayi).toBe(false)
  })

  it('telefon deseni `/iletisim` ile aynı kaynaktan', () => {
    /**
     * ⚠️ İki ayrı desen, bir gün biri güncellenip diğeri kalınca aynı
     * numaranın bir formda geçip diğerinde reddedildiği bir duruma
     * düşerdi. Hata mesajı ve davranış birebir aynı olmalı.
     */
    for (const ham of ['0532 123 45 67', '+905321234567', '5321234567']) {
      expect(basvuruSemasi.safeParse({ ...temel, telefon: ham }).success, ham).toBe(true)
    }
    expect(basvuruSemasi.safeParse({ ...temel, telefon: '123' }).success).toBe(false)
  })
})

describe('koruma katmanları — dördü birden', () => {
  const eylem = kodu('src/app/(site)/portfoye-ekle/eylemler.ts')

  it('bal küpü var ve sessizce başarılı görünüyor', () => {
    expect(eylem).toContain("veri.websitesi !== ''")
    expect(eylem).toMatch(/return \{ basarili: true \}/)
  })

  it('bal küpü dalında yükleme bileti DÖNMÜYOR', () => {
    /**
     * ⚠️ Dönseydi bot, kaydı oluşmamış bir başvuruya dosya yüklemeyi
     * deneyebilir ve biletin geçerli olduğunu görüp engellendiğini
     * anlardı.
     */
    const basla = eylem.indexOf("if (veri.websitesi !== '')")
    const dal = eylem.slice(basla, basla + 200)
    expect(dal).not.toContain('yuklemeIzni')
  })

  it('hız sınırı CF-Connecting-IP üzerinden ve IP yoksa UYGULANMIYOR', () => {
    expect(eylem).toContain('istemciAnahtari')
    expect(eylem).toContain('hizSinirindaMi')
    // ⚠️ Ortak "bilinmeyen" kovası, vekil hatasını hizmet kesintisine çevirirdi.
    expect(eylem).toContain('sinirAnahtari === null')
  })

  it('Turnstile BİR KEZ doğrulanıyor ve bilet ondan doğuyor', () => {
    /**
     * ⚠️ KARŞILAŞTIRMA ÇAĞRI YERLERİNE BAKIYOR, İÇE AKTARMA SATIRLARINA
     * DEĞİL. İlk hâl `indexOf('izinUret')` ile arıyordu ve dosyanın
     * başındaki `import` satırını buluyordu: iddia, kod doğru sırada
     * olduğu hâlde kırılıyordu.
     */
    const turnstileYeri = eylem.indexOf('await turnstileDogrula(')
    const biletYeri = eylem.indexOf('izinUret(basvuruId')
    expect(turnstileYeri).toBeGreaterThan(-1)
    expect(biletYeri).toBeGreaterThan(turnstileYeri)
  })

  it('Zod doğrulaması sunucuda ve ilk iş', () => {
    expect(eylem.indexOf('basvuruSemasi.safeParse')).toBeLessThan(eylem.indexOf('payload.create'))
  })

  it('YAZMA çağrıları `overrideAccess: false` — kancalar devrede', () => {
    /**
     * ⚠️ İDDİA DOSYANIN TAMAMINA DEĞİL YAZMA ÇAĞRILARINA BAKIYOR.
     *
     * İlk hâl `not.toContain('overrideAccess: true')` idi ve haklı
     * olarak kırıldı: fotoğraf yükleme yolunda İKİ OKUMA var
     * (`findByID` ve `find`) ve ikisi de `true` olmak zorunda — başvuru
     * koleksiyonunun okuması oturum istiyor, çağıran ise anonim
     * ziyaretçi. Yetki o çağrıda imzalı biletle kanıtlanıyor.
     *
     * Kural şu: KAYIT YAZAN her çağrı `false`. Okuma `true` olabilir ve
     * neden olduğu kaynakta yazılı.
     */
    const yazmalar = [...eylem.matchAll(/payload\.create\(\{[\s\S]*?\n    \}\)/g)]
    expect(yazmalar.length).toBeGreaterThanOrEqual(2)
    for (const [govde] of yazmalar) {
      expect(govde).toContain('overrideAccess: false')
      expect(govde).not.toContain('overrideAccess: true')
    }
  })

  it('sır yoksa bilet ÜRETİLMİYOR', () => {
    // İmzasız bir bilet, herkesin uydurabileceği bir yükleme yetkisi olurdu.
    expect(eylem).toMatch(/sir === ''/)
  })

  it('durum istemciden DAYATILAMIYOR', () => {
    /**
     * ⚠️ Kanca oluşturmada durumu daima ilk duruma çekiyor; istemci
     * başvuruyu "ilana dönüştü" olarak açamıyor.
     */
    const koleksiyon = kodu('src/collections/PortfoyBasvurulari.ts')
    expect(koleksiyon).toContain('durum: PORTFOY_BASVURU_ILK_DURUM')
    expect(eylem).not.toMatch(/durum: form\.get|durum: veri\./)
  })
})

describe('dosya yükleme güvenliği', () => {
  const eylem = kodu('src/app/(site)/portfoye-ekle/eylemler.ts')

  it('MIME SUNUCUDA, baytlardan doğrulanıyor', () => {
    expect(eylem).toContain('imzadanTur')
    expect(eylem).toContain('kabulEdilirMi')
    // ⚠️ `dosya.type` yalnızca GÜNLÜK için geçiliyor, karar ona bakmıyor.
    expect(eylem).not.toMatch(/KABUL\.includes\(dosya\.type\)/)
  })

  it('EXIF temizliği yükleme yolunda ZORUNLU adım', () => {
    const temizYeri = eylem.indexOf('gorseliTemizle')
    const yazmaYeri = eylem.indexOf("collection: 'basvuru-gorselleri'")
    expect(temizYeri).toBeGreaterThan(-1)
    expect(temizYeri).toBeLessThan(yazmaYeri)
    // Diske yazılan şey temizlenmiş tampon, ham dosya DEĞİL.
    expect(eylem).toContain('data: temiz.veri')
    expect(eylem).not.toMatch(/data: ham\b/)
  })

  it('sayı ve bayt bütçesi VERİTABANINDAN sayılıyor, biletten değil', () => {
    expect(eylem).toContain('AZAMI_FOTOGRAF')
    expect(eylem).toContain('AZAMI_TOPLAM_BAYT')
    expect(eylem).toContain("collection: 'basvuru-gorselleri'")
    // Bilete sayaç yazılmıyor: istemcide tutulan sayaç bir sayaç değildir.
    expect(kodu('src/lib/basvuru/izin.ts')).not.toMatch(/sayac|adet:/)
  })

  it('başvurunun VARLIĞI doğrulanıyor', () => {
    // Bilet imzalı ama başvuru silinmiş olabilir; olmayan kayda bağlı
    // dosya, hiçbir yerden görünmeyen bir disk tüketimi olurdu.
    expect(eylem).toContain('findByID')
  })

  it('yükleme yolunda da hız sınırı var', () => {
    const basla = eylem.indexOf('basvuruFotografiYukle')
    expect(eylem.slice(basla)).toContain('hizSinirindaMi')
  })
})

describe('karantina', () => {
  const karantina = kodu('src/collections/BasvuruGorselleri.ts')

  it('okuma HERKESE AÇIK DEĞİL', () => {
    /**
     * ⚠️ EN ÖNEMLİ İDDİA. `medya` koleksiyonunun okuması `herkesOkur` ve
     * olmak zorunda (sitenin bütün görselleri oradan geliyor). Anonim
     * ziyaretçinin yüklediği dosyayı oraya koymak, onu yüklendiği
     * saniyede internete açmak olurdu.
     */
    expect(karantina).toContain('read: kimseOkuyamaz')
    expect(karantina).not.toContain('read: herkesOkur')
  })

  it('karantina dizini `medya` kütüphanesinden AYRI', () => {
    expect(karantina).toContain('/karantina')
  })

  it('türev boyut üretilmiyor', () => {
    // Onaylanmayacak bir dosya için dört kez yeniden kodlama ve dört kat disk.
    expect(karantina).toContain('imageSizes: []')
  })

  it('başvuru bağı ZORUNLU — bağsız fotoğraf kaydı oluşmaz', () => {
    expect(karantina).toMatch(/name: 'basvuru'[\s\S]{0,200}required: true/)
  })

  it('silme yalnızca yöneticide', () => {
    expect(karantina).toContain('delete: yalnizcaYoneticiSiler')
  })

  it('başvuru silinince fotoğraflar da gidiyor', () => {
    /**
     * ⚠️ Veritabanı bunu YAPMIYOR: Payload ilişki için
     * `ON DELETE set null` üretirken sütun `NOT NULL`. Kanca olmadan
     * `kvkk-sil` fotoğraflı her başvuruda çökerdi.
     */
    const koleksiyon = kodu('src/collections/PortfoyBasvurulari.ts')
    expect(koleksiyon).toContain('beforeDelete')
    expect(koleksiyon).toMatch(/beforeDelete[\s\S]{0,600}collection: 'basvuru-gorselleri'/)

    const goc = oku('src/migrations/20261209_070306_portfoy_basvurulari.ts')
    // Çelişkinin kendisi: sütun NOT NULL ama FK set null.
    expect(goc).toContain('"basvuru_id" integer NOT NULL')
  })
})

describe('kişisel veri sınırları', () => {
  it('açık adres alan seviyesinde YALNIZCA YÖNETİCİ — read ve update birden', () => {
    /**
     * ⚠️ Yalnızca `read` kapatılsaydı danışman alanı göremez ama
     * yazabilirdi; boş bir kutuya yazılan değer, yöneticinin girdiği
     * adresi sessizce ezerdi.
     */
    const koleksiyon = kodu('src/collections/PortfoyBasvurulari.ts')
    expect(koleksiyon).toMatch(
      /name: 'acikAdres'[\s\S]{0,400}read: alanYalnizcaYonetici[\s\S]{0,120}update: alanYalnizcaYonetici/,
    )
  })

  it('mülk sahibinin iletişim bilgisi İLANA kopyalanmıyor', () => {
    /**
     * ⚠️ `Ilanlar` okuması yayındaki kayıtlar için herkese açık
     * (`yayindakileriHerkesOkur`): ilan yayına alındığı an kaydın bütün
     * alanları oturumsuz bir REST isteğiyle okunabiliyor. Telefonu ya da
     * adresi herhangi bir ilan alanına yazmak, onu yayın gününde
     * internete açmak olurdu.
     */
    const panel = kodu('src/lib/basvuru/panelEylemleri.ts')
    const basla = panel.indexOf("collection: 'ilanlar'")
    const bitir = panel.indexOf('overrideAccess: false', basla)
    const govde = panel.slice(basla, bitir)

    expect(govde).toContain('kaynakBasvuru')
    for (const alan of ['telefon', 'acikAdres', 'adSoyad', 'eposta']) {
      expect(govde, `ilan verisine ${alan} yazılmış`).not.toContain(`basvuru.${alan}`)
    }
  })

  it('mülk sahibinin açıklaması yayınlanan alana KONULMUYOR', () => {
    const panel = kodu('src/lib/basvuru/panelEylemleri.ts')
    expect(panel).not.toMatch(/aciklama: basvuru\.aciklama/)
  })

  it('başlık kişi adı DEĞİL mülkü tanıtıyor', () => {
    /**
     * ⚠️ `useAsTitle` panelin her yerinde görünüyor (bildirim, ilişki
     * seçici, son değişiklikler); başlığa kişi adı koymak kişisel veriyi
     * bakmayı istemediğimiz yerlere taşımak olurdu.
     */
    const koleksiyon = kodu('src/collections/PortfoyBasvurulari.ts')
    expect(koleksiyon).toContain("useAsTitle: 'ozet'")
    expect(koleksiyon).not.toContain("useAsTitle: 'adSoyad'")
  })

  it('KVKK: saklama bitişi yazılıyor ve bakım görevi bu koleksiyonu kapsıyor', () => {
    const koleksiyon = kodu('src/collections/PortfoyBasvurulari.ts')
    expect(koleksiyon).toContain('saklamaBitisi(onayAni)')

    const gorevler = kodu('src/lib/bakim/gorevler.ts')
    expect(gorevler).toContain("collection: 'portfoy-basvurulari'")
  })

  it('⚠️ Değerlemeler artık kapsamda — anonimleştirilerek', () => {
    /**
     * ⚠️ MEVCUT BİR BOŞLUĞUN TESTİ. `Degerlemeler` `saklamaBitis`
     * yazıyor ve alanı indeksliyor ama `kvkk-sil` onu hiç kapsamıyordu:
     * iletişim bilgisi bırakılmış değerlemeler süresiz saklanıyordu.
     *
     * ⚠️ Kayıt SİLİNMİYOR: mahalle + m² sinyali kişisel veri değil ve
     * değerli. Gitmesi gereken yalnızca ad/telefon/e-posta.
     */
    const gorevler = kodu('src/lib/bakim/gorevler.ts')
    expect(gorevler).toContain("collection: 'degerlemeler'")
    expect(gorevler).toMatch(/adSoyad: null[\s\S]{0,120}telefon: null[\s\S]{0,120}eposta: null/)
    expect(gorevler).toContain('iletisimVar: false')
    // ⚠️ Silme DEĞİL güncelleme: payload.delete çağrısı degerlemeler için yok.
    expect(gorevler).not.toMatch(/payload\.delete\(\{\s*collection: 'degerlemeler'/)
  })
})

describe('ilana dönüştürme — ikinci yayın yolu YOK', () => {
  const panel = kodu('src/lib/basvuru/panelEylemleri.ts')

  it('oluşan ilan DAİMA taslak ve durum SABİT yazılı', () => {
    expect(panel).toContain("durum: 'taslak'")
    expect(panel).not.toMatch(/durum: basvuru\.|durum: data\./)
    for (const yasak of ["'yayinda'", "'rezerve'", "'onay_bekliyor'"]) {
      expect(panel, yasak).not.toContain(yasak)
    }
  })

  it('EİDS alanları doldurulmuyor — kanca kapısı açık kalıyor', () => {
    for (const alan of ['eidsDurum', 'tasinmazNo', 'eidsYetkiBaslangic', 'eidsYetkiBitis']) {
      expect(panel, alan).not.toContain(alan)
    }
  })

  it('kancalar devrede — `overrideAccess: false` ve gerçek kullanıcı', () => {
    expect(panel).toContain('overrideAccess: false')
    expect(panel).toMatch(/user,\s*\n\s*\/\/|user,\s*\n\s*overrideAccess: false/)
  })

  it('üç eylemin hepsi YÖNETİCİ kapısından geçiyor', () => {
    expect(panel).toContain('yoneticiMi')
    const eylemler = ['basvuruyuIlanaDonustur', 'fotografiKutuphaneyeAl', 'fotografiReddet']
    for (const ad of eylemler) {
      const basla = panel.indexOf(`export async function ${ad}`)
      expect(basla, ad).toBeGreaterThan(-1)
      expect(panel.slice(basla, basla + 400), ad).toContain('yoneticiOturumu')
    }
  })

  it('ikinci kez çağrılamıyor', () => {
    expect(panel).toContain('mevcutIlan !== null')
  })

  it('mahalle yoksa ilan AÇILMIYOR', () => {
    // Uydurma bir mahalleye bağlamak, mahalle sayfalarının ve yatırım
    // skorunun dayandığı veriyi kirletirdi.
    expect(panel).toContain('mahalleId === null')
  })
})

describe('iki akış ayrı tutuluyor', () => {
  it('başvuru koleksiyonu `Talepler`den AYRI ve gerekçesi yazılı', () => {
    const koleksiyon = oku('src/collections/PortfoyBasvurulari.ts')
    expect(koleksiyon).toContain('NEDEN `Talepler` DEĞİL')
    // Skorlama bu koleksiyonda YOK.
    expect(kodu('src/collections/PortfoyBasvurulari.ts')).not.toContain('talepSkorla')
  })

  it('iki sayfa birbirine köprüyle bağlı', () => {
    expect(oku('src/app/(site)/portfoye-ekle/page.tsx')).toContain('/degerleme')
    expect(oku('src/components/degerleme/DegerlemeSihirbazi.tsx')).toContain('/portfoye-ekle')
  })

  it('köprü SONUÇ değil GİRDİ taşıyor', () => {
    /**
     * ⚠️ Rapor adreslerindeki kuralın aynısı: tahmini değeri adres
     * çubuğuna yazmak, düzenlenebilir bir sayıyı başvuru formuna
     * sokmak olurdu.
     */
    const sihirbaz = kodu('src/components/degerleme/DegerlemeSihirbazi.tsx')
    const basla = sihirbaz.indexOf('basvuruBaglantisi={')
    const govde = sihirbaz.slice(basla, basla + 250)
    expect(govde).toContain('mahalle')
    expect(govde).toContain('m2')
    for (const yasak of ['altDeger', 'ustDeger', 'tahmin']) {
      expect(govde, yasak).not.toContain(yasak)
    }
  })

  it('değerleme sonucu hâlâ DUVARSIZ — kural 6b bozulmadı', () => {
    const sihirbaz = oku('src/components/degerleme/DegerlemeSihirbazi.tsx')
    expect(sihirbaz).toContain('KİLİTLİ DEĞİL')
  })

  it('başvuru formunda iletişim ZORUNLU — ayrımın kendisi', () => {
    const koleksiyon = kodu('src/collections/PortfoyBasvurulari.ts')
    expect(koleksiyon).toMatch(/telefon === '' && eposta === ''/)
  })
})

describe('sayfa ve gezinme', () => {
  it('sayfa bölüm kapısıyla açılıyor ve kapı EN BAŞTA', () => {
    const sayfa = kodu('src/app/(site)/portfoye-ekle/page.tsx')
    const kapi = sayfa.indexOf("bolumKapisi('portfoye_ekle')")
    expect(kapi).toBeGreaterThan(-1)
    expect(kapi).toBeLessThan(sayfa.indexOf('Promise.all'))
  })

  it('"ilan yayınlamaz" uyarısı FORMDAN ÖNCE', () => {
    const sayfa = oku('src/app/(site)/portfoye-ekle/page.tsx')
    expect(sayfa.indexOf('Bu form bir ilan yayınlamaz')).toBeLessThan(
      sayfa.indexOf('<PortfoyBasvuruFormu'),
    )
  })

  it('üç adım anlatımı var', () => {
    const sayfa = oku('src/app/(site)/portfoye-ekle/page.tsx')
    expect(sayfa).toContain('Görüşme talebi gönderin')
    expect(sayfa).toContain('Yetkilendirme sözleşmesini düzenleyelim')
    expect(sayfa).toContain('EİDS ilan izni')
  })

  it('başlıkta ikinci altın CTA YOK — menüye eklendi', () => {
    const gezinme = oku('src/lib/gezinme.ts')
    expect(gezinme).toContain("adres: '/portfoye-ekle'")
    // Başlık eylemi tek ve değişmedi.
    expect(gezinme).toContain("BASLIK_EYLEMI = { ad: 'Değerleme isteyin'")
  })

  it('süre vaadi KODA GÖMÜLMEDİ', () => {
    /**
     * ⚠️ "Genellikle 1 iş günü içinde" cümlesini Aslıhan adına biz
     * yazarsak, tutulup tutulamayacağını bilmediğimiz bir söz vermiş
     * oluruz. Metin panelden geliyor ve boşken hiç gösterilmiyor.
     */
    /**
     * ⚠️ İDDİA YORUMSUZ KAYNAĞA BAKIYOR. Kararın gerekçesi tam olarak
     * "1 iş günü" cümlesinden söz ediyor; yorumları sayan bir denetim,
     * doğruladığı kararın gerekçesi yüzünden kırılırdı — bu depoda aynı
     * tuzağa daha önce de düşülmüş (`olcum.test.ts`).
     */
    const form = kodu('src/components/basvuru/PortfoyBasvuruFormu.tsx')
    expect(form).not.toContain('1 iş günü')
    expect(form).toContain("yanitSuresi !== ''")
    expect(oku('src/globals/KurumsalBilgiler.ts')).toContain('basvuruYanitSuresi')
  })

  it('site haritasında ve bölüm kapalıyken düşüyor', () => {
    expect(oku('src/app/sitemap.ts')).toContain("mutlakAdres('/portfoye-ekle')")
  })
})
