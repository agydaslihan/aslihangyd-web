import { APIError } from 'payload'
import type { CollectionConfig } from 'payload'

import {
  alanYalnizcaYonetici,
  herkesOlusturur,
  kimseOkuyamaz,
  yalnizcaPanel,
  yalnizcaYoneticiSiler,
} from '@/lib/erisim'
import { saklamaBitisi } from '@/lib/kvkk/saklama'
import {
  ILAN_TIPLERI,
  ODA_SAYILARI,
  PORTFOY_BASVURU_DURUMLARI,
  PORTFOY_BASVURU_ILK_DURUM,
} from '@/lib/secenekler'

/**
 * Portföy başvuruları — mülk sahibinin kendi mülkünü sunduğu kayıt.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ NEDEN `Talepler` DEĞİL — beş gerekçe, dördü kodda zaten verilmiş.
 *
 * 1. **Skorlama anlamsız olurdu.** `Talepler` her kaydetmede
 *    `talepSkorla()` çalıştırıyor ve bileşenleri ALICI niyetine göre
 *    (bütçe aralığı, mesaj ayrıntısı, talep tipi). Mülk sahibi
 *    başvurusunda o motor sayı üretir ama hiçbir şey ölçmez.
 *    `DanismanBasvurulari` tam bu gerekçeyle ayrılmış.
 * 2. **Huni farklı ve ortasında yasal bir kapı var.** `TALEP_DURUMLARI`
 *    bir alıcıyı izliyor; buradaki akışın ortasında yetkilendirme
 *    sözleşmesi duruyor.
 * 3. **KVKK veri kategorisi ve işleme amacı farklı.** Alıcının iletişim
 *    bilgisi ile mülk sahibinin ADRESİ ve mülk bilgisi aynı kategori
 *    değil; aydınlatma metni de ayrı olmak zorunda.
 * 4. **Alan şekli.** Birleştirmek `Talepler`e on sütun daha eklemek ve
 *    satırların neredeyse tamamında boş bırakmak demekti.
 * 5. **CRM listesi.** Müşteri talepleriyle mülk sahibi başvuruları aynı
 *    listede görünürdü.
 *
 * ⚠️ AMA KOPYALANMADI, YENİDEN KULLANILDI: `saklamaBitisi()`, erişim
 * yardımcıları, Turnstile + bal küpü + hız sınırı + Zod zinciri ve
 * eşleştirme motoru (`crm/eslestirme.ts`) aynen kullanılıyor.
 *
 * ⚠️ `/degerleme` İLE SINIRI İLAN EDİLMİŞ BİR SINIR.
 *
 * `Degerlemeler` koleksiyonu zaten mahalle, m², oda, kat, bina yaşı ve
 * opsiyonel iletişim topluyor — alan örtüşmesi ~%70. Ayrı tutulmalarının
 * sebebi alanlar DEĞİL, verilen söz:
 *
 *   · `/degerleme`     → ARAÇ. Sonuç duvarsız, iletişim opsiyonel,
 *                        kayıt bir SİNYAL (CLAUDE.md kural 6b).
 *   · `/portfoye-ekle` → BAŞVURU. İletişim zorunlu, kayıt bir TAAHHÜT.
 *
 * Birleştirmek, iletişimi zorunlu kılan bir akışı "sonucu kilitlemiyoruz"
 * garantisiyle aynı tabloya koymak olurdu.
 *
 * ⚠️ BU FORM BİR İLAN YAYINLAMAZ. Başvurudan üretilen ilan DAİMA taslak
 * açılıyor ve EİDS alanları boş olduğu için mevcut kanca yayını zaten
 * engelliyor. İkinci bir yayın yolu AÇILMADI.
 * ─────────────────────────────────────────────────────────────────────────
 */
export const PortfoyBasvurulari: CollectionConfig = {
  slug: 'portfoy-basvurulari',

  labels: { singular: 'Portföy Başvurusu', plural: 'Portföy Başvuruları' },

  access: {
    // Form gönderimi herkese açık; okuma kesinlikle değil.
    create: herkesOlusturur,
    /**
     * ⚠️ DANIŞMAN DA OKUYOR — iş akışı bunu gerektiriyor: mülk sahibini
     * arayıp mülkü konuşacak olan kişi o. Ama AÇIK ADRES alan seviyesinde
     * yöneticide kalıyor (aşağıda): danışman, yetki sözleşmesi
     * imzalanmadan önce kapı numarasını bilmek zorunda değil ve kaydı en
     * çok kimliklendiren alan o.
     */
    read: kimseOkuyamaz,
    update: yalnizcaPanel,
    // ⚠️ Silme yalnızca yöneticide — bkz. lib/erisim.ts gerekçesi.
    delete: yalnizcaYoneticiSiler,
  },

  admin: {
    group: 'CRM',
    useAsTitle: 'ozet',
    defaultColumns: ['ozet', 'islemTuru', 'durum', 'telefon', 'createdAt'],
    description:
      'Mülk sahiplerinin portföye sunduğu taşınmazlar. ⚠️ Bu kayıtlar bir ilan DEĞİL: ' +
      'ilan ancak yetkilendirme tamamlanıp EİDS koşulları sağlandığında yayınlanır.',
    listSearchableFields: ['ozet', 'adSoyad', 'telefon', 'eposta'],
  },

  hooks: {
    /**
     * ─────────────────────────────────────────────────────────────────────
     * ⚠️ FOTOĞRAFLAR ELLE SİLİNİYOR — VERİTABANI BUNU YAPMIYOR, YAPAMIYOR.
     *
     * Payload ilişki alanları için `ON DELETE set null` üretiyor ama
     * `basvuru` alanı `required: true`, yani sütun `NOT NULL`. İkisi bir
     * arada ÇELİŞKİ: başvuru silinmeye çalışıldığında veritabanı NULL
     * yazmak istiyor, kısıt buna izin vermiyor ve silme hata veriyor.
     *
     * Göçte görüldü:
     *   "basvuru_id" integer NOT NULL
     *   ... ON DELETE set null
     *
     * Bu kancanın olmaması iki şeyi birden bozuyordu:
     *   · `kvkk-sil` bakım görevi fotoğraflı her başvuruda ÇÖKER — yani
     *     saklama süresi dolan kişisel veri silinmez ve bunu kimse fark
     *     etmez (görev raporu hata yazar, kimse okumaz);
     *   · yönetici panelden bir başvuruyu silemez, sebebi anlaşılmayan
     *     bir veritabanı hatası alır.
     *
     * ⚠️ `ON DELETE cascade`a çevirmek de bir çözüm olurdu ama göç
     * dosyasını elle düzenlemek gerekirdi ve Payload'ın bir sonraki şema
     * üretimi onu geri alırdı. Kanca, şema üreticisiyle çatışmıyor.
     *
     * ⚠️ `overrideAccess: true` BURADA DOĞRU: bu bir temizlik, bir
     * kullanıcı işlemi değil. Silme yetkisi çağıran yolda (koleksiyonun
     * `delete` kuralı ya da kullanıcısız bakım görevi) zaten denetlendi;
     * fotoğrafın ayrıca yetki istemesi, yetkili bir silmenin yarısını
     * yapıp bırakmasına yol açardı.
     * ─────────────────────────────────────────────────────────────────────
     */
    beforeDelete: [
      async ({ id, req }) => {
        try {
          await req.payload.delete({
            collection: 'basvuru-gorselleri',
            where: { basvuru: { equals: id } },
            overrideAccess: true,
          })
        } catch (hata) {
          /**
           * ⚠️ HATA YUTULMUYOR, FIRLATILIYOR. Fotoğraflar silinemediyse
           * başvurunun silinmesi de başarısız olmalı: yarım silinmiş bir
           * kayıt, hangi dosyanın kime ait olduğu bilinmeyen bir disk
           * artığı bırakırdı — hem KVKK hem düzen açısından daha kötü.
           */
          req.payload.logger.error(
            `[basvuru] Fotoğraflar silinemedi (başvuru ${String(id)}): ` +
              (hata instanceof Error ? hata.message : String(hata)),
          )
          throw hata
        }
      },
    ],

    beforeChange: [
      ({ data, operation, originalDoc }) => {
        const kayit = { ...(originalDoc ?? {}), ...data } as Record<string, unknown>

        /**
         * Panelde okunabilir başlık — `useAsTitle` için.
         *
         * ⚠️ AD SOYAD BAŞLIK OLARAK KULLANILMIYOR. Liste ekranı panelin
         * her yerinde (bildirim, ilişki seçici, son değişiklikler)
         * görünüyor; başlığa kişi adı koymak, kişisel veriyi bakmayı
         * istemediğimiz yerlere taşımak olurdu. Başlık MÜLKÜ tanıtıyor.
         */
        const mahalleAdi = typeof kayit.mahalleDisi === 'string' ? kayit.mahalleDisi.trim() : ''
        const parcalar = [
          typeof kayit.portfoyTuru === 'string' ? kayit.portfoyTuru : null,
          typeof kayit.brutM2 === 'number' ? `${kayit.brutM2} m²` : null,
          typeof kayit.odaSayisi === 'string' ? kayit.odaSayisi : null,
          mahalleAdi === '' ? null : mahalleAdi,
        ].filter(Boolean)

        const ozet = parcalar.length > 0 ? parcalar.join(' · ') : 'Portföy başvurusu'

        if (operation !== 'create') {
          // Onay bilgileri geçmişe dönük değiştirilemez.
          return {
            ...data,
            ozet,
            kvkkOnay: originalDoc?.kvkkOnay ?? data.kvkkOnay,
            kvkkOnayTarihi: originalDoc?.kvkkOnayTarihi ?? data.kvkkOnayTarihi,
            saklamaBitis: originalDoc?.saklamaBitis ?? data.saklamaBitis,
          }
        }

        /**
         * ⚠️ AÇIK RIZA OLMADAN KİŞİSEL VERİ İŞLENMEZ.
         *
         * Bu kontrol arayüzdeki onay kutusundan BAĞIMSIZDIR: sunucu eylemi
         * atlanıp REST API'ye doğrudan istek atılsa da geçerli.
         */
        if (kayit.kvkkOnay !== true) {
          throw new APIError(
            'Başvurunuzu alabilmemiz için kişisel verilerin işlenmesine ilişkin ' +
              'aydınlatma metnini onaylamanız gerekiyor.',
            400,
            undefined,
            true,
          )
        }

        /**
         * ⚠️ İLETİŞİM ZORUNLU — VE BU AYRIMIN TA KENDİSİ.
         *
         * `/degerleme` iletişim istemiyor (kural 6b: sonuç kilitli değil).
         * Burada ise kayıt bir taahhüt: "sizinle görüşeceğiz" diyoruz ve
         * görüşecek bir kanal olmadan o söz tutulamaz. Telefon VEYA
         * e-posta yeterli; ikisini birden istemek dönüşümü düşürürdü.
         */
        const telefon = typeof kayit.telefon === 'string' ? kayit.telefon.trim() : ''
        const eposta = typeof kayit.eposta === 'string' ? kayit.eposta.trim() : ''
        if (telefon === '' && eposta === '') {
          throw new APIError(
            'Sizinle iletişime geçebilmemiz için telefon ya da e-posta bırakmanız gerekiyor.',
            400,
            undefined,
            true,
          )
        }

        /**
         * ⚠️ MAHALLE ZORUNLU AMA İKİ YOLDAN GELİYOR: listeden seçim ya da
         * "listede yok" kutusuna yazılan ad. İkisi de boşsa kayıt
         * anlamsız — hangi mülkten söz edildiği bilinmiyor.
         *
         * ⚠️ Ergene ve Çerkezköy gibi komşu yerleşimler bilinçli olarak
         * serbest metinle kabul ediliyor: portföy oraya uzandığında form
         * engel olmamalı.
         */
        const mahalleSecili = kayit.mahalle !== null && kayit.mahalle !== undefined
        if (!mahalleSecili && mahalleAdi === '') {
          throw new APIError(
            'Taşınmazın bulunduğu mahalleyi seçin ya da listede yoksa adını yazın.',
            400,
            undefined,
            true,
          )
        }

        const onayAni = new Date()
        return {
          ...data,
          ozet,
          durum: PORTFOY_BASVURU_ILK_DURUM,
          kvkkOnayTarihi: onayAni.toISOString(),
          saklamaBitis: saklamaBitisi(onayAni).toISOString(),
        }
      },
    ],
  },

  fields: [
    {
      name: 'durum',
      type: 'select',
      label: 'Takip durumu',
      required: true,
      defaultValue: PORTFOY_BASVURU_ILK_DURUM,
      index: true,
      options: [...PORTFOY_BASVURU_DURUMLARI],
      admin: { position: 'sidebar' },
    },
    {
      name: 'olusanIlan',
      type: 'relationship',
      relationTo: 'ilanlar',
      label: 'Oluşan ilan',
      admin: {
        position: 'sidebar',
        readOnly: true,
        description:
          '"İlana dönüştür" ile üretilen TASLAK ilan. ⚠️ Bağ korunuyor: ilan yayına ' +
          'alındıktan sonra da hangi başvurudan geldiği izlenebilmeli.',
      },
    },
    { name: 'ozet', type: 'text', label: 'Özet', admin: { hidden: true } },
    {
      /**
       * ⚠️ KENAR ÇUBUĞUNDA: başvuruyu okuyan kişinin ilk sorusu "bunu
       * ilana çevirebilir miyim?" ve cevabı sekmelerin arkasında
       * aranmamalı.
       */
      name: 'ilanaDonustur',
      type: 'ui',
      admin: {
        position: 'sidebar',
        components: { Field: '@/components/panel/BasvuruIlanaDonustur#default' },
      },
    },

    {
      type: 'tabs',
      tabs: [
        {
          label: 'Taşınmaz',
          fields: [
            {
              type: 'row',
              fields: [
                {
                  name: 'islemTuru',
                  type: 'select',
                  label: 'İşlem türü',
                  required: true,
                  index: true,
                  options: [...ILAN_TIPLERI],
                  admin: { width: '50%' },
                },
                {
                  name: 'portfoyTuru',
                  type: 'select',
                  label: 'Portföy türü',
                  options: [
                    { value: 'konut', label: 'Konut' },
                    { value: 'isyeri', label: 'İş yeri' },
                    { value: 'arsa', label: 'Arsa' },
                    { value: 'depo', label: 'Depo' },
                  ],
                  admin: { width: '50%' },
                },
              ],
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'mahalle',
                  type: 'relationship',
                  relationTo: 'mahalleler',
                  label: 'Mahalle',
                  index: true,
                  admin: { width: '50%' },
                },
                {
                  name: 'mahalleDisi',
                  type: 'text',
                  label: 'Mahalle listede yoksa',
                  admin: {
                    width: '50%',
                    description:
                      'Mülk sahibinin yazdığı yer adı. Ergene, Çerkezköy gibi komşu ' +
                      'yerleşimler bilinçli olarak serbest metinle kabul ediliyor.',
                  },
                },
              ],
            },
            {
              name: 'baslik',
              type: 'text',
              label: 'Mülk sahibinin verdiği başlık',
            },
            {
              name: 'fiyatBeklentisi',
              type: 'number',
              label: 'Fiyat beklentisi (₺)',
              min: 0,
              admin: {
                components: { Field: '@/components/panel/TurkceSayiAlani#default' },
                description:
                  '⚠️ Mülk sahibinin BEKLENTİSİ, bir değerleme değil. Rayiç ve mahalle ' +
                  'verisiyle karşılaştırılacak bir girdi.',
              },
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'brutM2',
                  type: 'number',
                  label: 'Brüt m²',
                  min: 0,
                  admin: { width: '50%' },
                },
                { name: 'netM2', type: 'number', label: 'Net m²', min: 0, admin: { width: '50%' } },
              ],
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'odaSayisi',
                  type: 'select',
                  label: 'Oda sayısı',
                  options: [...ODA_SAYILARI],
                  admin: { width: '33%' },
                },
                {
                  name: 'bulunduguKat',
                  type: 'text',
                  label: 'Bulunduğu kat',
                  admin: { width: '33%' },
                },
                {
                  name: 'binaYasi',
                  type: 'number',
                  label: 'Bina yaşı',
                  min: 0,
                  admin: { width: '34%' },
                },
              ],
            },
            {
              name: 'aciklama',
              type: 'textarea',
              label: 'Mülk sahibinin açıklaması',
            },
          ],
        },

        {
          label: 'Fotoğraflar',
          description:
            '⚠️ KARANTİNA. Bu fotoğraflar siteye ÇIKMAZ ve oturumsuz hiç kimse ' +
            'göremez. EXIF (GPS dâhil) yükleme anında temizlenmiştir. Kütüphaneye ' +
            'almak için her satırdaki düğmeyi kullanın.',
          fields: [
            {
              name: 'fotograflar',
              type: 'join',
              collection: 'basvuru-gorselleri',
              on: 'basvuru',
              label: 'Gönderilen fotoğraflar',
            },
            {
              name: 'fotografOnayi',
              type: 'ui',
              admin: {
                components: { Field: '@/components/panel/BasvuruFotograflari#default' },
              },
            },
          ],
        },

        {
          label: 'Bu mülkü arayan var mı?',
          description:
            'Kayıtlı taleplerden bu mülke uyabilecekler. Sıralamadır, karar değil — ' +
            'buradan otomatik hiçbir şey yapılmaz.',
          fields: [
            {
              name: 'eslesenTalepler',
              type: 'ui',
              admin: {
                components: { Field: '@/components/panel/BasvuruEslesmeleri#default' },
              },
            },
          ],
        },

        {
          label: 'İletişim (KVKK)',
          description:
            'Bu alanlar kaydın hukuki dayanağıdır. Onay bilgileri otomatik doldurulur ' +
            've sonradan değiştirilemez.',
          fields: [
            {
              type: 'row',
              fields: [
                {
                  name: 'adSoyad',
                  type: 'text',
                  label: 'Ad soyad',
                  required: true,
                  admin: { width: '50%' },
                },
                { name: 'telefon', type: 'text', label: 'Telefon', admin: { width: '50%' } },
              ],
            },
            { name: 'eposta', type: 'email', label: 'E-posta' },
            {
              /**
               * ─────────────────────────────────────────────────────────
               * ⚠️ AÇIK ADRES — ALAN SEVİYESİNDE YALNIZCA YÖNETİCİ.
               *
               * Danışman kaydın geri kalanını görüyor çünkü mülk sahibini
               * arayıp mülkü konuşacak olan o. Ama kapı numarasına
               * yetki sözleşmesi imzalanmadan önce ihtiyacı yok ve kaydı
               * en çok kimliklendiren alan bu: mahalle + m² bir mülkü
               * tanımlıyor, açık adres bir EVİ.
               *
               * ⚠️ Dürüst sınır: danışman telefonu görüyor, dolayısıyla
               * amaç anonimlik DEĞİL — amaç sözleşme öncesinde açılan
               * yüzeyi küçük tutmak.
               *
               * ⚠️ `read` VE `update` İKİSİ BİRDEN kapalı. Yalnızca
               * `read` kapatılsaydı danışman alanı göremez ama
               * yazabilirdi; boş bir kutuya yazılan değer, yöneticinin
               * girdiği adresi sessizce ezerdi.
               * ─────────────────────────────────────────────────────────
               */
              name: 'acikAdres',
              type: 'textarea',
              label: 'Açık adres',
              access: {
                read: alanYalnizcaYonetici,
                update: alanYalnizcaYonetici,
              },
              admin: {
                description:
                  '⚠️ Yalnızca YÖNETİCİ görür. Danışmana kapalı: yetki sözleşmesi ' +
                  'imzalanmadan önce kapı numarası gerekmiyor.',
              },
            },
            {
              name: 'kvkkOnay',
              type: 'checkbox',
              label: 'Aydınlatma metni onaylandı',
              required: true,
              defaultValue: false,
              admin: { readOnly: true, description: 'Onay olmadan kayıt oluşturulamaz.' },
            },
            {
              name: 'kvkkOnayTarihi',
              type: 'date',
              label: 'Onay tarihi',
              admin: {
                readOnly: true,
                date: { pickerAppearance: 'dayAndTime', displayFormat: 'd MMMM yyyy HH:mm' },
              },
            },
            {
              name: 'saklamaBitis',
              type: 'date',
              label: 'Saklama süresi bitişi',
              index: true,
              admin: {
                readOnly: true,
                date: { pickerAppearance: 'dayOnly', displayFormat: 'd MMMM yyyy' },
                description:
                  'Bu tarihten sonra kayıt otomatik silinir (`kvkk-sil` bakım görevi). ' +
                  'Fotoğraflar da birlikte gider.',
              },
            },
            {
              name: 'pazarlamaOnayi',
              type: 'checkbox',
              label: 'Ticari elektronik ileti (bülten) onayı',
              defaultValue: false,
              admin: {
                readOnly: true,
                description:
                  'Ayrı bir onaydır. İşaretli değilse bu kişiye bülten/kampanya ' + 'gönderilemez.',
              },
            },
            {
              name: 'gonderildigiSayfa',
              type: 'text',
              label: 'Formun doldurulduğu sayfa',
              admin: { readOnly: true },
            },
          ],
        },

        {
          label: 'Notlar',
          fields: [
            {
              name: 'notlar',
              type: 'array',
              label: 'Görüşme notları',
              labels: { singular: 'Not', plural: 'Notlar' },
              fields: [
                {
                  name: 'tarih',
                  type: 'date',
                  label: 'Tarih',
                  admin: { date: { pickerAppearance: 'dayAndTime' } },
                },
                { name: 'metin', type: 'textarea', label: 'Not', required: true },
              ],
            },
          ],
        },
      ],
    },
  ],

  timestamps: true,
}
