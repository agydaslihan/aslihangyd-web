'use server'

import { headers } from 'next/headers'

import { izinDogrula, izinUret } from '@/lib/basvuru/izin'
import {
  AZAMI_DOSYA_BAYT,
  AZAMI_FOTOGRAF,
  AZAMI_TOPLAM_BAYT,
  gonderilenAdiTemizle,
  guvenliDosyaAdi,
} from '@/lib/basvuru/izin'
import { basvuruSemasi, hatalariCoz, type BasvuruDurumu } from '@/lib/basvuru/sema'
import { PORTFOY_BASVURU_ILK_DURUM } from '@/lib/secenekler'
import { hizSinirindaMi, istemciAnahtari, istemciIpsi } from '@/lib/guvenlik/hizSiniri'
import { turnstileDogrula } from '@/lib/guvenlik/turnstile'
import { gorseliTemizle } from '@/lib/medya/exif'
import { imzadanTur, kabulEdilirMi, redGerekcesi, IMZA_BAYTI } from '@/lib/medya/imzaTur'
import { payloadGetir } from '@/lib/veri/istemci'

/**
 * Portföy başvurusu — mülk sahibinin kendi mülkünü sunduğu form.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ BU `/iletisim` FORMUNDAN DAHA HASSAS VE DÖRT KATMANIN HEPSİ DURUYOR:
 * bal küpü · hız sınırı (CF-Connecting-IP) · Turnstile · sunucu Zod.
 * Üstüne KVKK kancası (`kvkkOnay` olmadan kayıt oluşmaz) ve iletişim
 * zorunluluğu koleksiyonda ayrıca zorlanıyor — bu eylem atlanıp REST
 * API'ye doğrudan istek atılsa da geçerli.
 *
 * ⚠️ SIRA BİR DÖNÜŞÜM KARARI: BAŞVURU ÖNCE KAYDEDİLİYOR.
 *
 * Fotoğraflar formla birlikte gönderilmiyor; başvuru kaydedildikten sonra
 * imzalı bir biletle tek tek yükleniyor (gerekçe `lib/basvuru/izin.ts`).
 * Böylece bir fotoğraf yüklenemezse başvuru yine kayıtlı ve mülk
 * sahibine ulaşılabilir — fotoğraf bir ek, hiçbir zaman bir kapı.
 *
 * ⚠️ OTOMATİK E-POSTA GİTMİYOR (SMTP yok). Panelde bildirim VAR
 * (`lib/bildirim/motor.ts`); olmasaydı başvurular fark edilmeden
 * birikirdi ve "1 iş günü içinde ararız" sözü tutulamazdı.
 * ─────────────────────────────────────────────────────────────────────────
 */
export async function portfoyBasvurusuGonder(
  _oncekiDurum: BasvuruDurumu,
  form: FormData,
): Promise<BasvuruDurumu> {
  const sonuc = basvuruSemasi.safeParse({
    islemTuru: form.get('islemTuru') ?? '',
    mahalle: form.get('mahalle') ?? '',
    mahalleDisi: form.get('mahalleDisi') ?? '',
    adSoyad: form.get('adSoyad') ?? '',
    telefon: form.get('telefon') ?? '',
    eposta: form.get('eposta') ?? '',
    portfoyTuru: form.get('portfoyTuru') ?? '',
    baslik: form.get('baslik') ?? '',
    fiyatBeklentisi: form.get('fiyatBeklentisi') ?? '',
    brutM2: form.get('brutM2') ?? '',
    netM2: form.get('netM2') ?? '',
    binaYasi: form.get('binaYasi') ?? '',
    odaSayisi: form.get('odaSayisi') ?? '',
    bulunduguKat: form.get('bulunduguKat') ?? '',
    acikAdres: form.get('acikAdres') ?? '',
    aciklama: form.get('aciklama') ?? '',
    // Onay kutuları gönderilmezse FormData'da hiç bulunmaz.
    kvkkOnay: form.get('kvkkOnay') === 'on',
    pazarlamaOnayi: form.get('pazarlamaOnayi') === 'on',
    websitesi: form.get('websitesi') ?? '',
    turnstileJetonu: form.get('cf-turnstile-response') ?? '',
  })

  if (!sonuc.success) {
    return { basarili: false, hatalar: hatalariCoz(sonuc.error) }
  }

  const veri = sonuc.data

  /**
   * Bal küpü: sessizce başarılı görün, kaydetme.
   *
   * ⚠️ `yuklemeIzni` DÖNMÜYOR. Dönseydi bot, kaydı oluşmamış bir
   * başvuruya dosya yüklemeyi deneyebilir ve biletin geçerli olduğunu
   * görüp engellendiğini anlardı.
   */
  if (veri.websitesi !== '') {
    return { basarili: true }
  }

  const basliklar = await headers()

  /**
   * ⚠️ IP belirlenemiyorsa hız sınırı UYGULANMAZ — `/iletisim` ve
   * `/danisman-ol` ile aynı gerekçe: ortak bir "bilinmeyen" kovası, ters
   * vekil yapılandırmasındaki bir hatayı doğrudan hizmet kesintisine
   * çevirirdi (form beşinci gönderimden sonra HERKESE kapanır).
   */
  const sinirAnahtari = istemciAnahtari(basliklar, 'portfoy-basvuru')

  if (sinirAnahtari === null) {
    if (process.env.NODE_ENV === 'production') {
      console.warn(
        '[guvenlik] İstemci IP başlığı yok — portföy başvurusunda hız sınırı ' +
          'uygulanamadı. Caddy trusted_proxies / header_up yapılandırmasını kontrol ' +
          'edin (docs/ISLETME-REHBERI.md §5.5).',
      )
    }
  } else {
    const sinir = hizSinirindaMi(sinirAnahtari)
    if (!sinir.gecebilir) {
      const dakika = Math.ceil(sinir.yenidenDeneSaniye / 60)
      return {
        basarili: false,
        genelHata:
          `Kısa sürede çok fazla başvuru gönderildi. ${dakika} dakika sonra tekrar ` +
          'deneyebilirsiniz.',
      }
    }
  }

  /**
   * ⚠️ TURNSTILE BURADA, BİR KEZ. Jeton tek kullanımlık; fotoğraf
   * yüklemeleri onu tekrar doğrulayamaz. Yükleme yetkisi bu
   * doğrulamadan DOĞAN imzalı bilete bağlı — "Turnstile başarılı
   * olmadan yükleme başlamasın" şartı bu zincirle sağlanıyor.
   */
  const turnstile = await turnstileDogrula(
    veri.turnstileJetonu,
    istemciIpsi(basliklar) ?? undefined,
  )
  if (!turnstile.gecerli) {
    return { basarili: false, genelHata: turnstile.hata ?? undefined }
  }

  try {
    const payload = await payloadGetir()

    const mahalleId = veri.mahalle === '' ? null : await mahalleIdBul(payload, veri.mahalle)

    const kayit = await payload.create({
      collection: 'portfoy-basvurulari',
      data: {
        /**
         * ⚠️ `durum` BURADAN GÖNDERİLİYOR AMA KANCA ONU EZİYOR.
         *
         * Tip zorunlu kıldığı için yazılı; gerçek kapı koleksiyonun
         * `beforeChange` kancası: oluşturmada durum daima
         * `PORTFOY_BASVURU_ILK_DURUM`. Yani istemci — bu eylem atlanıp
         * REST'e doğrudan istek atılsa bile — başvuruyu "ilana dönüştü"
         * olarak açamıyor. Sihirbazdaki `durum: 'taslak'` kuralının aynısı.
         */
        durum: PORTFOY_BASVURU_ILK_DURUM,
        islemTuru: veri.islemTuru,
        mahalle: mahalleId ?? undefined,
        /**
         * ⚠️ Mahalle seçildiyse serbest metin YAZILMIYOR. İkisi birden
         * dolu olsaydı panelde hangisinin geçerli olduğu sorulamaz
         * hâle gelirdi.
         */
        mahalleDisi: mahalleId === null ? veri.mahalleDisi || undefined : undefined,
        adSoyad: veri.adSoyad,
        telefon: veri.telefon || undefined,
        eposta: veri.eposta || undefined,
        portfoyTuru: veri.portfoyTuru,
        baslik: veri.baslik || undefined,
        fiyatBeklentisi: veri.fiyatBeklentisi,
        brutM2: veri.brutM2,
        netM2: veri.netM2,
        binaYasi: veri.binaYasi,
        odaSayisi: veri.odaSayisi,
        bulunduguKat: veri.bulunduguKat || undefined,
        acikAdres: veri.acikAdres || undefined,
        aciklama: veri.aciklama || undefined,
        kvkkOnay: veri.kvkkOnay,
        pazarlamaOnayi: veri.pazarlamaOnayi,
        gonderildigiSayfa: basliklar.get('referer') ?? undefined,
      },
      /**
       * ⚠️ `overrideAccess: false` ve `user: null`: eylem giriş yapmamış
       * ziyaretçi adına çalışıyor, koleksiyonun `create` kuralı zaten
       * herkese açık ve KVKK kancası devrede kalıyor.
       */
      overrideAccess: false,
      user: null,
    })

    const basvuruId = Number(kayit.id)
    const sir = process.env.PAYLOAD_SECRET ?? ''

    return {
      basarili: true,
      basvuruNo: basvuruId,
      /**
       * ⚠️ Sır yoksa bilet ÜRETİLMİYOR. İmzasız bir bilet, herkesin
       * uydurabileceği bir yükleme yetkisi olurdu; fotoğraf yükleme
       * sessizce devre dışı kalıyor ve başvuru yine kaydedilmiş oluyor.
       */
      yuklemeIzni: sir === '' ? undefined : izinUret(basvuruId, sir).bilet,
    }
  } catch {
    // Kullanıcıya teknik ayrıntı gösterilmez; alternatif kanal önerilir.
    return {
      basarili: false,
      genelHata:
        'Başvurunuz kaydedilemedi. Bağlantı sorunu olabilir — birkaç dakika sonra tekrar ' +
        "deneyebilir veya bize WhatsApp'tan yazabilirsiniz.",
    }
  }
}

export interface FotografSonucu {
  basarili: boolean
  hata?: string
  /** Panelde görünecek işlem notu — istemcide gösterilmiyor, günlükte var. */
  not?: string
}

/**
 * Başvuruya fotoğraf ekler — KARANTİNAYA.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ ŞARTNAMENİN ALTI MADDESİ, ALTISI AYRI YERDE ZORLANIYOR:
 *
 *  1. En fazla 10 dosya / 8 MB   → burada, sayım VERİTABANINDAN
 *  2. MIME SUNUCUDA doğrulanıyor → `imzadanTur()` baytlara bakıyor
 *  3. EXIF temizleniyor          → `gorseliTemizle()` yeniden kodluyor
 *  4. Karantina                  → ayrı koleksiyon, `read: yalnizcaPanel`
 *  5. Çalıştırılabilir yol yok   → Payload rota işleyicisi, statik kök değil
 *  6. Rastgele dosya adı         → `guvenliDosyaAdi()`
 *
 * ⚠️ SAYI VE BAYT BÜTÇESİ VERİTABANINDAN SAYILIYOR, BİLETTEN DEĞİL.
 * Bilete yazılan bir sayaç istemcide tutulurdu ve istemcide tutulan
 * sayaç bir sayaç değildir.
 *
 * ⚠️ HIZ SINIRI BURADA DA VAR. Bilet bir yükleme yetkisi; sızdırılırsa
 * zararı sayı/bayt bütçesiyle sınırlı ama bütçeyi hızla tüketmesini de
 * engellemek gerekiyor.
 * ─────────────────────────────────────────────────────────────────────────
 */
export async function basvuruFotografiYukle(form: FormData): Promise<FotografSonucu> {
  const bilet = String(form.get('izin') ?? '')
  const sir = process.env.PAYLOAD_SECRET ?? ''

  if (sir === '') {
    return { basarili: false, hata: 'Fotoğraf yükleme şu anda kullanılamıyor.' }
  }

  const izin = izinDogrula(bilet, sir)
  if (!izin.gecerli) {
    return {
      basarili: false,
      hata:
        izin.sebep === 'suresi_doldu'
          ? 'Yükleme süresi doldu. Başvurunuz kaydedildi; fotoğrafları WhatsApp’tan gönderebilirsiniz.'
          : 'Yükleme izni geçersiz. Başvurunuz kaydedildi; fotoğrafları WhatsApp’tan gönderebilirsiniz.',
    }
  }

  const basliklar = await headers()
  const sinirAnahtari = istemciAnahtari(basliklar, 'basvuru-fotograf')
  if (sinirAnahtari !== null) {
    const sinir = hizSinirindaMi(sinirAnahtari, { adet: AZAMI_FOTOGRAF * 2, pencereMs: 5 * 60_000 })
    if (!sinir.gecebilir) {
      return { basarili: false, hata: 'Çok hızlı yükleme yapıldı. Biraz bekleyip tekrar deneyin.' }
    }
  }

  const dosya = form.get('dosya')
  if (!(dosya instanceof File) || dosya.size === 0) {
    return { basarili: false, hata: 'Dosya alınamadı.' }
  }

  if (dosya.size > AZAMI_DOSYA_BAYT) {
    return {
      basarili: false,
      hata: `Dosya çok büyük (${Math.round(dosya.size / 1_000_000)} MB). En fazla 8 MB.`,
    }
  }

  try {
    const payload = await payloadGetir()

    /**
     * ⚠️ BAŞVURUNUN VARLIĞI DOĞRULANIYOR. Bilet imzalı ama başvuru
     * silinmiş olabilir (yönetici sildi, saklama süresi doldu). Olmayan
     * bir kayda bağlı dosya, hiçbir yerden görünmeyen bir disk tüketimi
     * olurdu.
     */
    const basvuru = await payload.findByID({
      collection: 'portfoy-basvurulari',
      id: izin.icerik.basvuruId,
      depth: 0,
      /**
       * ⚠️ YALNIZCA `id` OKUNUYOR. Varlık kontrolü için kaydın tamamını
       * çekmek, mülk sahibinin adını, telefonunu ve AÇIK ADRESİNİ anonim
       * bir isteğin bellek alanına taşımak olurdu — hiçbirine ihtiyaç
       * yokken.
       *
       * ⚠️ `overrideAccess: true` ZORUNLU ve dar: koleksiyonun okuması
       * oturum istiyor, çağıran ise anonim ziyaretçi. Yetki bu çağrıda
       * imzalı biletle kanıtlandı (`izinDogrula`); `false` geçmek, kendi
       * başvurusuna fotoğraf ekleyen kişiyi reddetmek olurdu.
       */
      // ⚠️ `id` seçilemiyor (Payload onu daima döndürüyor); en küçük
      // alan seçilerek kaydın geri kalanı bellekten uzak tutuluyor.
      select: { durum: true },
      overrideAccess: true,
    })
    if (!basvuru) {
      return { basarili: false, hata: 'Başvuru bulunamadı.' }
    }

    const mevcut = await payload.find({
      collection: 'basvuru-gorselleri',
      where: { basvuru: { equals: izin.icerik.basvuruId } },
      limit: AZAMI_FOTOGRAF + 1,
      depth: 0,
      // ⚠️ Yalnızca bütçe hesabı için gereken alan.
      select: { filesize: true },
      overrideAccess: true,
    })

    if (mevcut.docs.length >= AZAMI_FOTOGRAF) {
      return { basarili: false, hata: `En fazla ${AZAMI_FOTOGRAF} fotoğraf yükleyebilirsiniz.` }
    }

    const mevcutBayt = mevcut.docs.reduce(
      (toplam, kayit) => toplam + (typeof kayit.filesize === 'number' ? kayit.filesize : 0),
      0,
    )
    if (mevcutBayt + dosya.size > AZAMI_TOPLAM_BAYT) {
      return {
        basarili: false,
        hata: 'Fotoğrafların toplam boyutu sınırı aştı. Daha az fotoğraf gönderin.',
      }
    }

    const ham = Buffer.from(await dosya.arrayBuffer())

    /**
     * ⚠️ TÜR BEYANA DEĞİL BAYTLARA GÖRE. `dosya.type` ve uzantı ikisi de
     * istemciden geliyor ve ikisi de serbest metin;
     * `curl -F "dosya=@kabuk.php;type=image/jpeg"` tek satır.
     */
    const tur = imzadanTur(ham.subarray(0, IMZA_BAYTI))
    if (!kabulEdilirMi(tur)) {
      return { basarili: false, hata: redGerekcesi(tur) }
    }

    /**
     * ⚠️ YENİDEN KODLAMA — temizliğin kendisi. EXIF/XMP/IPTC (yani GPS)
     * gidiyor, poliglot dosyaya eklenmiş yük gidiyor, yön bilgisi
     * piksele taşınıyor. Gerekçenin tamamı `lib/medya/exif.ts` içinde.
     */
    const temiz = await gorseliTemizle(ham, dosya.type)
    if ('hata' in temiz) {
      payload.logger.warn(`[basvuru] Fotoğraf işlenemedi: ${temiz.hata}`)
      return {
        basarili: false,
        hata: 'Fotoğraf işlenemedi. Başka bir fotoğraf deneyebilir misiniz?',
      }
    }

    await payload.create({
      collection: 'basvuru-gorselleri',
      data: {
        basvuru: izin.icerik.basvuruId,
        durum: 'karantina',
        gonderilenAd: gonderilenAdiTemizle(dosya.name),
        islemNotu: temiz.not,
      },
      file: {
        data: temiz.veri,
        mimetype: temiz.mimetype,
        // ⚠️ Gönderilen ad ATILIYOR; gerekçe `guvenliDosyaAdi` üzerinde.
        name: guvenliDosyaAdi(izin.icerik.oturum, mevcut.docs.length + 1),
        size: temiz.veri.byteLength,
      },
      overrideAccess: false,
      user: null,
    })

    return { basarili: true, not: temiz.not }
  } catch (hata) {
    console.error('[basvuru] Fotoğraf yüklenemedi:', hata instanceof Error ? hata.message : hata)
    return { basarili: false, hata: 'Fotoğraf yüklenemedi. Tekrar deneyebilirsiniz.' }
  }
}

/** Slug'dan mahalle kimliği bulur. Bulunamazsa `null` — başvuru yine kaydedilir. */
async function mahalleIdBul(
  payload: Awaited<ReturnType<typeof payloadGetir>>,
  slug: string,
): Promise<number | null> {
  const sonuc = await payload.find({
    collection: 'mahalleler',
    where: { slug: { equals: slug } },
    limit: 1,
    depth: 0,
  })
  const kayit = sonuc.docs[0]
  return typeof kayit?.id === 'number' ? kayit.id : null
}
