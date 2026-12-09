import { z } from 'zod'

import { ILAN_TIPLERI, ODA_SAYILARI, type IlanTipi, type OdaSayisi } from '@/lib/secenekler'

/**
 * Portföy başvuru formu doğrulaması.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ ÜÇ ZORUNLU ALAN, VE SAYI BÜYÜTÜLMEYECEK.
 *
 * Zorunlu: işlem türü · mahalle · iletişim (ad + telefon VEYA e-posta).
 * Gerisi opsiyonel ve öyle kalmalı — her zorunlu alan dönüşümü düşürüyor
 * ve gerisi telefonda konuşuluyor. Bu formun işi bilgi toplamak değil,
 * BİR GÖRÜŞME BAŞLATMAK.
 *
 * ⚠️ `adSoyad` ZORUNLU ama bir "alan" olarak değil iletişimin parçası
 * olarak: "sizinle görüşeceğiz" diyen bir akışta kime hitap edileceği
 * bilinmek zorunda.
 *
 * ⚠️ Aynı şema hem istemcide (anında geri bildirim) hem sunucuda (gerçek
 * kapı) kullanılıyor. Sunucu doğrulaması pazarlığa kapalı.
 * ─────────────────────────────────────────────────────────────────────────
 */

/**
 * Türkiye cep telefonu.
 *
 * ⚠️ Desen `lib/talep/sema.ts` ile BİREBİR AYNI ve bilinçli olarak
 * kopyalanmadı — oradan içe aktarılıyor. İki ayrı desen, bir gün biri
 * güncellenip diğeri kalınca aynı numaranın bir formda geçip diğerinde
 * reddedildiği bir duruma düşerdi.
 */
export { hatalariCoz, type FormDurumu } from '@/lib/talep/sema'

const TELEFON_DESENI = /^(?:\+?90|0)?[\s(]*5\d{2}[\s)]*[\s-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}$/

const ISLEM_TURLERI = ILAN_TIPLERI.map((secenek) => secenek.value) as [IlanTipi, ...IlanTipi[]]
const ODA_DEGERLERI = ODA_SAYILARI.map((secenek) => secenek.value) as [OdaSayisi, ...OdaSayisi[]]

const istegeBagliMetin = z.string({ error: 'Bu alan metin olmalı.' }).trim().default('')

/**
 * Opsiyonel sayı alanı.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ BOŞ DİZE `0` DEĞİL `undefined` OLUYOR. `Number('')` sıfır dönüyor;
 * doğrudan dönüştürülse "brüt m²: 0" yazan bir kayıt oluşur ve panelde
 * gerçek bir ölçüm gibi görünürdü. Boş alan, girilmemiş alandır.
 *
 * ⚠️ ALANIN HİÇ GÖNDERİLMEMESİ DE KABUL EDİLİYOR — ve bu bir hata
 * düzeltmesi. İlk hâl yalnızca `z.literal('')` ve sayıyı kabul ediyordu;
 * anahtar FormData'da hiç bulunmadığında (`undefined`) iki daldan
 * hiçbirine uymuyor ve şema ÇEVİRİSİ OLMAYAN bir Zod mesajı üretiyordu:
 * "Invalid input". Kullanıcı bunu, isteğe bağlı bir alanı boş bıraktığı
 * için görürdü.
 *
 * Üretimde fark edilmiyordu çünkü sunucu eylemi her alanı `?? ''` ile
 * gönderiyor. Yani kusur, tek bir çağrı yerinin savunmasına bağlıydı —
 * şemanın kendisi kırılgandı. Birim testi yakaladı.
 * ─────────────────────────────────────────────────────────────────────────
 */
function istegeBagliSayi(enCok: number, hata: string) {
  return (
    z
      /**
       * ⚠️ `.optional()` ŞART, `z.undefined()` dalı YETMİYOR. Zod 4'te bir
       * nesne anahtarının "gönderilmemiş olabilirliği" birleşimin içindeki
       * `undefined` dalından değil şemanın `optional` olmasından geliyor;
       * birleşime dal eklemek anahtarı yine ZORUNLU bırakıyordu.
       */
      .union([z.literal(''), z.coerce.number({ error: hata })])
      .optional()
      .transform((deger) => (deger === '' || deger === undefined ? undefined : deger))
      .refine(
        (deger) => deger === undefined || (Number.isFinite(deger) && deger >= 0 && deger <= enCok),
        hata,
      )
  )
}

/**
 * Opsiyonel seçim alanı.
 *
 * ⚠️ `istegeBagliSayi` ile aynı gerekçe: boş dize DE, hiç gönderilmemiş
 * olmak DA geçerli bir "seçmedim" hâli.
 */
function istegeBagliSecim<T extends readonly [string, ...string[]]>(degerler: T) {
  return z
    .union([z.literal(''), z.enum(degerler)])
    .optional()
    .transform((deger) => (deger === '' || deger === undefined ? undefined : deger))
}

export const basvuruSemasi = z
  .object({
    /* ── Zorunlu üçlü ─────────────────────────────────────────────── */

    islemTuru: z.enum(ISLEM_TURLERI, {
      error: 'Satmak mı kiraya vermek mi istiyorsunuz? Birini seçin.',
    }),

    /**
     * Mahalle — kimlik ya da "listede yok" metni.
     *
     * ⚠️ İKİ ALAN TEK ZORUNLULUK. Listeden seçim yapılmadıysa serbest
     * metin kabul ediliyor; Çorlu dışına uzanan portföy (Ergene,
     * Çerkezköy) formda engele takılmamalı.
     */
    mahalle: istegeBagliMetin,
    mahalleDisi: istegeBagliMetin.refine(
      (deger) => deger.length <= 80,
      'Yer adı en fazla 80 karakter olabilir.',
    ),

    adSoyad: z
      .string({ error: 'Size nasıl hitap edelim? Adınızı yazar mısınız?' })
      .trim()
      .min(2, 'Size nasıl hitap edelim? Adınızı yazar mısınız?')
      .max(120, 'Ad soyad en fazla 120 karakter olabilir.'),

    telefon: istegeBagliMetin.refine(
      (deger) => deger === '' || TELEFON_DESENI.test(deger),
      'Telefon numarasını 05XX XXX XX XX biçiminde yazar mısınız?',
    ),

    eposta: istegeBagliMetin.refine(
      (deger) => deger === '' || z.email().safeParse(deger).success,
      'E-posta adresi geçerli görünmüyor. Örn: ad@ornek.com',
    ),

    /* ── Opsiyonel ────────────────────────────────────────────────── */

    portfoyTuru: istegeBagliSecim(['konut', 'isyeri', 'arsa', 'depo'] as const),

    baslik: istegeBagliMetin.refine(
      (deger) => deger.length <= 160,
      'Başlık en fazla 160 karakter olabilir.',
    ),

    /**
     * ⚠️ Üst sınır 500 milyon ₺ ve bu bir saçmalık süzgeci, bir fiyat
     * görüşü değil: yanlışlıkla fazla sıfır yazılan değer panelde gerçek
     * bir beklenti gibi durup eşleştirme motorunu bozardı.
     */
    fiyatBeklentisi: istegeBagliSayi(500_000_000, 'Fiyat beklentisini sayı olarak yazın.'),
    brutM2: istegeBagliSayi(100_000, 'Brüt m² değerini sayı olarak yazın.'),
    netM2: istegeBagliSayi(100_000, 'Net m² değerini sayı olarak yazın.'),
    binaYasi: istegeBagliSayi(200, 'Bina yaşını sayı olarak yazın.'),

    odaSayisi: istegeBagliSecim(ODA_DEGERLERI),

    bulunduguKat: istegeBagliMetin.refine(
      (deger) => deger.length <= 40,
      'Kat bilgisi en fazla 40 karakter olabilir.',
    ),

    acikAdres: istegeBagliMetin.refine(
      (deger) => deger.length <= 400,
      'Adres en fazla 400 karakter olabilir.',
    ),

    aciklama: istegeBagliMetin.refine(
      (deger) => deger.length <= 2000,
      'Açıklama en fazla 2000 karakter olabilir.',
    ),

    /* ── KVKK ve koruma ───────────────────────────────────────────── */

    kvkkOnay: z
      .boolean({ error: 'Başvurunuzu alabilmemiz için aydınlatma metnini onaylamanız gerekiyor.' })
      .refine(
        (deger) => deger === true,
        'Başvurunuzu alabilmemiz için aydınlatma metnini onaylamanız gerekiyor.',
      ),

    pazarlamaOnayi: z.boolean({ error: 'Bu alan onay kutusu olmalı.' }).default(false),

    /**
     * Bal küpü alanı (honeypot).
     *
     * ⚠️ Adı `websitesi` — `/iletisim` formuyla AYNI. Ad bir bot için
     * ipucu değil (ikisi de görünmez ve ikisi de doldurulunca sessizce
     * başarılı görünüyor); aynı olması bizim için bir kolaylık: tek bir
     * ad, tek bir denetim deseni (`formKorumasi.test.ts`).
     */
    websitesi: istegeBagliMetin,

    /**
     * Turnstile jetonu.
     *
     * ⚠️ İsteğe bağlı: Turnstile yapılandırılmamışsa istemci hiç jeton
     * göndermiyor ve form yine çalışmalı. Kapı `turnstile.ts` içinde —
     * anahtar VARSA doğrulama zorunlu.
     */
    turnstileJetonu: istegeBagliMetin,
  })
  .refine((veri) => veri.telefon !== '' || veri.eposta !== '', {
    message: 'Sizinle görüşebilmemiz için telefon veya e-posta adresinizden birini yazın.',
    path: ['telefon'],
  })
  .refine((veri) => veri.mahalle !== '' || veri.mahalleDisi !== '', {
    message: 'Taşınmazın mahallesini seçin ya da listede yoksa adını yazın.',
    path: ['mahalle'],
  })

export type BasvuruVerisi = z.infer<typeof basvuruSemasi>

/**
 * Form gönderiminin sonucu.
 *
 * ⚠️ `yuklemeIzni` BAŞARILI GÖNDERİMDE DÖNÜYOR ve akışın sırasını
 * belirliyor: başvuru ÖNCE kaydediliyor, fotoğraflar SONRA yükleniyor.
 * Fotoğraf yüklenemezse başvuru yine kayıtlı ve mülk sahibine
 * ulaşılabilir — fotoğraf bir ek, hiçbir zaman bir kapı.
 */
export interface BasvuruDurumu {
  basarili: boolean
  hatalar?: Record<string, string>
  genelHata?: string
  /** İmzalı yükleme bileti — yalnızca başarılı gönderimde. */
  yuklemeIzni?: string
  /** Onay ekranında gösterilecek başvuru numarası. */
  basvuruNo?: number
}
