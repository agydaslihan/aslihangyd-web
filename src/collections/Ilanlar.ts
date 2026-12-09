import { turAlanlari } from '@/lib/medya/turAlanlari'
import { videoAlanlari } from '@/lib/medya/videoAlanlari'
import type { CollectionConfig } from 'payload'

import { CEPHE_YONLERI } from '@/lib/gunes/cephe'

import {
  EIDS_DURUMLARI,
  EIDS_DURUM_ETIKETLERI,
  eidsKaynagi,
  ILAN_DURUMLARI,
  ILAN_DURUM_ETIKETLERI,
} from '@/lib/eids'
import { yalnizcaPanel, yalnizcaYoneticiSiler, yayindakileriHerkesOkur } from '@/lib/erisim'
import {
  BINA_KULLANIM_DURUMLARI,
  ILAN_KATEGORILERI,
  ILAN_TIPLERI,
  ISINMA_TIPLERI,
  ODA_SAYILARI,
  TAPU_DURUMLARI,
  VARSAYILAN_IL,
  VARSAYILAN_ILCE,
} from '@/lib/secenekler'

import { eidsYayinEngeli } from './hooks/eidsYayinEngeli'
import { onayAkisi } from './hooks/onayAkisi'
import { ilanGostergeleri } from './hooks/ilanGostergeleri'
import { seoAlanlari, slugAlani } from './ortakAlanlar'

/**
 * İlanlar — portföydeki taşınmazlar.
 *
 * ⚠️ EİDS: `eidsYayinEngeli` kancası, EİDS koşulları sağlanmadan ilanın
 * herkese açık bir duruma alınmasını engeller. İkinci savunma hattı olarak
 * `access.read` de yalnızca yayındaki kayıtları dışarı verir.
 */
export const Ilanlar: CollectionConfig = {
  slug: 'ilanlar',
  labels: { singular: 'İlan', plural: 'İlanlar' },

  access: {
    read: yayindakileriHerkesOkur,
    create: yalnizcaPanel,
    update: yalnizcaPanel,
    // ⚠️ Silme yalnızca yöneticide — bkz. lib/erisim.ts gerekçesi.
    delete: yalnizcaYoneticiSiler,
  },

  admin: {
    useAsTitle: 'baslik',
    defaultColumns: ['baslik', 'durum', 'tip', 'fiyat', 'eidsYetkiBitis', 'updatedAt'],
    description:
      'Portföydeki taşınmazlar. Bir ilan yayına alınabilmesi için EİDS yetkisinin geçerli olması zorunludur.',
    listSearchableFields: ['baslik', 'tasinmazNo', 'ada', 'parsel'],
  },

  hooks: {
    /**
     * Sıra bilinçli:
     *  1. `ilanGostergeleri` — türetilmiş alanlar (kira çarpanı, getiri)
     *  2. `onayAkisi` — durum değişikliğini rol açısından denetler
     *  3. `eidsYayinEngeli` — yasal yayın engeli
     *
     * Onay kapısı EİDS'ten ÖNCE: danışman eksik EİDS'li bir ilanı doğrudan
     * yayına almaya çalıştığında "EİDS eksik" değil "bu yönetici işi,
     * onaya gönderin" mesajını görmeli. İkincisi eyleme dönük olan.
     * ⚠️ Onay adımı EİDS kancasının yerine geçmez; yönetici de EİDS
     * koşulları sağlanmadan yayına alamaz.
     */
    beforeChange: [ilanGostergeleri, onayAkisi, eidsYayinEngeli],
  },

  fields: [
    // ── Kenar çubuğu ──────────────────────────────────────────────────────
    {
      /**
       * ─────────────────────────────────────────────────────────────────────
       * ⚠️ BAĞ İKİ YÖNLÜ OLMAK ZORUNDA.
       *
       * Başvuru kaydı `olusanIlan` ile ilana bakıyor. Tersi olmasaydı,
       * taslak ilanı açan kişi onun nereden geldiğini bilemezdi: mülk
       * sahibinin kim olduğu, ne anlattığı ve hangi fotoğrafları
       * gönderdiği sorulamaz hâle gelirdi.
       *
       * ⚠️ BAĞ BİR REFERANS, VERİ DEĞİL. Mülk sahibinin adı, telefonu ve
       * adresi ilana KOPYALANMIYOR: bu koleksiyonun okuması yayındaki
       * kayıtlar için herkese açık (`yayindakileriHerkesOkur`), yani ilan
       * yayına alındığı an bütün alanları oturumsuz okunabiliyor. Kimlik
       * numarası tek başına kişisel veri değil; başvuru koleksiyonunun
       * okuması ise oturum istiyor ve Payload yetkisiz ilişkileri
       * doldurmuyor.
       * ─────────────────────────────────────────────────────────────────────
       */
      name: 'kaynakBasvuru',
      type: 'relationship',
      relationTo: 'portfoy-basvurulari',
      label: 'Kaynak portföy başvurusu',
      admin: {
        position: 'sidebar',
        readOnly: true,
        description:
          'Bu ilan bir mülk sahibi başvurusundan üretildiyse kaydı burada. Mülk sahibinin ' +
          'iletişim bilgisi ve açıklaması o kayıtta durur — ilana kopyalanmaz.',
      },
    },
    {
      name: 'durum',
      type: 'select',
      label: 'Yayın durumu',
      required: true,
      defaultValue: 'taslak',
      index: true,
      options: ILAN_DURUMLARI.map((value) => ({ value, label: ILAN_DURUM_ETIKETLERI[value] })),
      admin: {
        position: 'sidebar',
        /**
         * ⚠️ Liste sütununda durumun yanında EİDS eksiği de gösteriliyor.
         * Bir ilanın neden taslakta kaldığını öğrenmek için onu açmak
         * gerekiyordu; on ilan için on kez.
         */
        components: { Cell: '@/components/panel/IlanDurumHucresi#default' },
        description:
          'Danışmansanız: ilanı hazırlayıp "Onay bekliyor" seçin — yönetici EİDS ' +
          'bilgilerini doğrulayıp yayınlar. Vazgeçerseniz "Taslak"a geri çekebilirsiniz. ' +
          'Yayın kararı yöneticide, çünkü yetki belgesi işletme sahibinin adına. ' +
          '⚠️ "Yayında" veya "Rezerve" için EİDS sekmesindeki tüm koşullar ayrıca sağlanmalıdır.',
      },
    },
    slugAlani('baslik'),
    {
      name: 'danisman',
      type: 'relationship',
      relationTo: 'kullanicilar',
      label: 'Sorumlu danışman',
      admin: { position: 'sidebar' },
    },
    {
      name: 'oneCikan',
      type: 'checkbox',
      label: 'Ana sayfada öne çıkar',
      defaultValue: false,
      admin: { position: 'sidebar' },
    },
    {
      name: 'gizliPortfoy',
      type: 'checkbox',
      label: 'Gizli portföy (off-market)',
      defaultValue: false,
      index: true,
      admin: {
        position: 'sidebar',
        description:
          'İşaretliyse ilanın adresi, fotoğrafları ve detayları herkese gösterilmez; ' +
          'yalnızca mahalle, kategori, m² aralığı ve fiyat bandı görünür. (Faz 2B modülü)',
      },
    },

    // ── Sekmeler ──────────────────────────────────────────────────────────
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Temel',
          fields: [
            {
              name: 'baslik',
              type: 'text',
              label: 'İlan başlığı',
              required: true,
              maxLength: 120,
              admin: {
                // ⚠️ Başlık gösterimde cümle düzenine çevriliyor (SEO); kayıt
                // değiştirilmiyor. Bkz. `lib/metin/baslik.ts`.
                description:
                  'Örn: "Muhittin Mahallesi\'nde 3+1, 135 m², asansörlü". Rakam ve mahalle adı ' +
                  'geçsin — arama motorunda fark eder. ' +
                  '⚠️ CÜMLE DÜZENİNDE yazın: tamamı büyük harf başlıklar arama sonuçlarında ' +
                  'bağırıyor gibi görünür. Büyük harfle yazılmış bir başlık sitede otomatik ' +
                  'düzeltilir, ama kayıttaki metin sizin yazdığınız gibi kalır.',
              },
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'tip',
                  type: 'select',
                  label: 'İlan tipi',
                  required: true,
                  defaultValue: 'satilik',
                  index: true,
                  options: [...ILAN_TIPLERI],
                  admin: { width: '50%' },
                },
                {
                  name: 'kategori',
                  type: 'select',
                  label: 'Kategori',
                  required: true,
                  defaultValue: 'konut',
                  index: true,
                  options: [...ILAN_KATEGORILERI],
                  admin: { width: '50%' },
                },
              ],
            },
            {
              name: 'ozet',
              type: 'textarea',
              label: 'Kısa özet',
              maxLength: 300,
              admin: {
                description:
                  'Liste kartlarında ve paylaşımlarda görünen 1-2 cümle. Boş bırakılırsa açıklamanın başı kullanılır.',
              },
            },
            {
              name: 'aciklama',
              type: 'richText',
              label: 'Açıklama',
            },
            seoAlanlari,
          ],
        },

        {
          label: 'Konum ve tapu',
          fields: [
            {
              type: 'row',
              fields: [
                {
                  name: 'il',
                  type: 'text',
                  label: 'İl',
                  required: true,
                  defaultValue: VARSAYILAN_IL,
                  admin: { width: '33%' },
                },
                {
                  name: 'ilce',
                  type: 'text',
                  label: 'İlçe',
                  required: true,
                  defaultValue: VARSAYILAN_ILCE,
                  admin: { width: '33%' },
                },
                {
                  name: 'mahalle',
                  type: 'relationship',
                  relationTo: 'mahalleler',
                  label: 'Mahalle',
                  required: true,
                  index: true,
                  admin: { width: '34%' },
                },
              ],
            },
            {
              name: 'adres',
              type: 'text',
              label: 'Açık adres (yayınlanmaz)',
              admin: {
                description:
                  'Yalnızca yönetim panelinde görünür, siteye çıkmaz. Randevu ve dosya takibi için.',
              },
            },
            {
              name: 'konum',
              type: 'point',
              label: 'Harita konumu',
              admin: {
                components: { Field: '@/components/panel/KonumAlani#default' },
                description:
                  'Haritadaki konum. Gizli portföyde tam nokta yerine mahalle merkezi gösterilir.',
              },
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'ada',
                  type: 'text',
                  label: 'Ada',
                  admin: {
                    width: '50%',
                    // ⚠️ Kaynak metni sihirbazla ORTAK — `lib/eids/ilerleme.ts`.
                    description: `${eidsKaynagi('ada')} Yayın için zorunludur (EİDS).`,
                  },
                },
                {
                  name: 'parsel',
                  type: 'text',
                  label: 'Parsel',
                  admin: {
                    width: '50%',
                    description: `${eidsKaynagi('parsel')} Yayın için zorunludur (EİDS).`,
                  },
                },
              ],
            },
            {
              name: 'tapuDurumu',
              type: 'select',
              label: 'Tapu durumu',
              options: [...TAPU_DURUMLARI],
            },
          ],
        },

        {
          label: 'EİDS',
          description:
            'Elektronik İlan Doğrulama Sistemi. Bu sekmedeki koşullar sağlanmadan ilan yayına alınamaz — ' +
            'bu bir yasal zorunluluktur, uyarı değildir.',
          fields: [
            {
              name: 'eidsDurum',
              type: 'select',
              label: 'Yetki durumu',
              index: true,
              options: EIDS_DURUMLARI.map((value) => ({
                value,
                label: EIDS_DURUM_ETIKETLERI[value],
              })),
              admin: {
                description:
                  'Mülk sahibi e-Devlet → "EİDS Taşınmaz İlanı Yetkilendirme İşlemleri" üzerinden işletmeyi yetkilendirir. ' +
                  'Yalnızca "Yetkili" durumunda ilan yayınlanabilir.',
              },
            },
            {
              name: 'tasinmazNo',
              type: 'text',
              label: 'EİDS taşınmaz numarası',
              index: true,
              admin: {
                description:
                  `${eidsKaynagi('tasinmazNo')} ` +
                  'İlan sayfasında "Doğrulanmış İlan" rozetiyle birlikte ziyaretçiye gösterilir.',
              },
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'eidsYetkiBaslangic',
                  type: 'date',
                  label: 'Yetki başlangıcı',
                  admin: {
                    width: '50%',
                    description: eidsKaynagi('yetkiBaslangic'),
                    date: { pickerAppearance: 'dayOnly', displayFormat: 'd MMMM yyyy' },
                  },
                },
                {
                  name: 'eidsYetkiBitis',
                  type: 'date',
                  label: 'Yetki bitişi',
                  index: true,
                  admin: {
                    width: '50%',
                    date: { pickerAppearance: 'dayOnly', displayFormat: 'd MMMM yyyy' },
                    description:
                      `${eidsKaynagi('yetkiBitis')} ` +
                      'Süre dolduğunda ilan otomatik olarak yayından kaldırılır.',
                  },
                },
              ],
            },
          ],
        },

        {
          label: 'Fiyat ve yatırım',
          description:
            '⚠️ BİNLİK AYIRICI KULLANMAYIN: sayı alanı noktayı ondalık ayırıcı sayar, ' +
            '"2.550" yazdığınızda kaydedilen değer 2,55 olur. Doğrusu: 2550.',
          fields: [
            /**
             * ⚠️ ÖLÇEK UYARISI EN ÜSTTE — rakamlardan ÖNCE. Altta dursaydı
             * kaydet düğmesine giden kişi onu hiç görmezdi.
             */
            {
              name: 'olcekUyarisi',
              type: 'ui',
              admin: { components: { Field: '@/components/panel/OlcekUyarisi#default' } },
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'fiyat',
                  type: 'number',
                  label: 'Fiyat (₺)',
                  min: 0,
                  index: true,
                  admin: {
                    components: { Field: '@/components/panel/TurkceSayiAlani#default' },
                    width: '50%',
                    description: 'Kiralık ilanlarda aylık kira bedelidir.',
                  },
                },
                {
                  name: 'paraBirimi',
                  type: 'select',
                  label: 'Para birimi',
                  defaultValue: 'TRY',
                  options: [
                    { value: 'TRY', label: 'Türk lirası (₺)' },
                    { value: 'USD', label: 'ABD doları ($)' },
                    { value: 'EUR', label: 'Euro (€)' },
                  ],
                  admin: { width: '50%' },
                },
              ],
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'tahminiKira',
                  type: 'number',
                  label: 'Tahmini aylık kira (₺/ay)',
                  min: 0,
                  admin: {
                    components: { Field: '@/components/panel/TurkceSayiAlani#default' },
                    width: '50%',
                    description:
                      'Satılık ilanlarda yatırım göstergelerini bu alan besler. ' +
                      'Bilmiyorsan BOŞ BIRAK — tahmini rakam yazma, göstergeler boş durumda kalsın.',
                    condition: (data) => data?.tip === 'satilik',
                  },
                },
                {
                  name: 'aidat',
                  type: 'number',
                  label: 'Aylık aidat (₺/ay)',
                  min: 0,
                  admin: {
                    width: '50%',
                    components: { Field: '@/components/panel/TurkceSayiAlani#default' },
                  },
                },
              ],
            },
            {
              name: 'pazarlikPayi',
              type: 'checkbox',
              label: 'Pazarlık payı var',
              defaultValue: false,
            },

            {
              type: 'collapsible',
              label: 'Hesaplanan yatırım göstergeleri (otomatik)',
              admin: {
                initCollapsed: false,
                description:
                  'Bu üç değer kaydettiğinde otomatik hesaplanır, elle girilemez. ' +
                  'Kira bilgisi girilmemişse boş kalır — uydurma sayı üretilmez. ' +
                  'Sitede gösterilirken yanlarında "yatırım tavsiyesi değildir" ibaresi yer alır.',
              },
              fields: [
                {
                  type: 'row',
                  fields: [
                    {
                      name: 'kiraCarpani',
                      type: 'number',
                      /**
                       * ⚠️ Türkçe sayı girdisi BURADA YOK — bu alan kancayla
                       * hesaplanıyor, insan yazmıyor. Yazılamayan bir alanda
                       * ayrıştırıcının yapacağı iş de yok.
                       */
                      label: 'Kira çarpanı',
                      admin: {
                        width: '33%',
                        readOnly: true,
                        description: 'fiyat ÷ (kira × 12)',
                      },
                    },
                    {
                      name: 'brutGetiri',
                      type: 'number',
                      label: 'Brüt getiri (%)',
                      admin: { width: '33%', readOnly: true },
                    },
                    {
                      name: 'amortismanYili',
                      type: 'number',
                      label: 'Amortisman (yıl)',
                      admin: { width: '34%', readOnly: true },
                    },
                  ],
                },
              ],
            },
          ],
        },

        {
          label: 'Nitelikler',
          fields: [
            {
              type: 'row',
              fields: [
                {
                  name: 'brutM2',
                  type: 'number',
                  label: 'Brüt m²',
                  min: 0,
                  admin: {
                    width: '50%',
                    components: { Field: '@/components/panel/TurkceSayiAlani#default' },
                  },
                },
                {
                  name: 'netM2',
                  type: 'number',
                  label: 'Net m²',
                  min: 0,
                  admin: {
                    width: '50%',
                    components: { Field: '@/components/panel/TurkceSayiAlani#default' },
                  },
                },
              ],
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'odaSayisi',
                  type: 'select',
                  label: 'Oda sayısı',
                  index: true,
                  options: [...ODA_SAYILARI],
                  admin: {
                    width: '50%',
                    condition: (data) => data?.kategori === 'konut',
                  },
                },
                {
                  name: 'banyoSayisi',
                  type: 'number',
                  label: 'Banyo sayısı',
                  min: 0,
                  admin: { width: '50%', condition: (data) => data?.kategori === 'konut' },
                },
              ],
            },
            {
              /**
               * Cephe yönü — Güneş Haritası'nın girdisi.
               *
               * ⚠️ ÇOKLU SEÇİM: köşe daireler iki cephe alır ve ikisi de
               * ayrı ayrı raporlanıyor.
               *
               * ⚠️ BOŞ BIRAKILABİLİR VE TAHMİN EDİLMEZ. Bir dairenin
               * cephesi koordinattan çıkarılamaz; bilinmiyorsa güneş
               * verileri yine gösteriliyor (gün doğumu/batımı konuma
               * bağlı) ama cephe analizi boş durum gösteriyor.
               * "Muhtemelen güney" demek, alım kararı doğrudan bu bilgiye
               * dayandığı için uydurma veri yasağının en pahalı ihlali
               * olurdu.
               */
              name: 'cepheYonu',
              type: 'select',
              hasMany: true,
              label: 'Cephe yönü',
              options: CEPHE_YONLERI.map((yon) => ({ value: yon.value, label: yon.label })),
              admin: {
                description:
                  'Taşınmazın hangi yöne baktığı. Köşe daireler için birden fazla seçin. ' +
                  'Bilmiyorsanız BOŞ BIRAKIN — tahmin edilmez, güneş haritasında boş durum gösterilir.',
              },
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'bulunduguKat',
                  type: 'text',
                  label: 'Bulunduğu kat',
                  admin: { width: '33%', description: 'Örn: 3, Zemin, Bahçe katı' },
                },
                {
                  name: 'toplamKat',
                  type: 'number',
                  label: 'Toplam kat',
                  min: 0,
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
              name: 'isinma',
              type: 'select',
              label: 'Isıtma',
              options: [...ISINMA_TIPLERI],
            },
            {
              name: 'kullanimDurumu',
              type: 'select',
              label: 'Kullanım durumu',
              options: [...BINA_KULLANIM_DURUMLARI],
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'esyali',
                  type: 'checkbox',
                  label: 'Eşyalı',
                  defaultValue: false,
                  admin: { width: '33%' },
                },
                {
                  name: 'krediyeUygun',
                  type: 'checkbox',
                  label: 'Krediye uygun',
                  defaultValue: false,
                  admin: { width: '33%' },
                },
                {
                  name: 'asansor',
                  type: 'checkbox',
                  label: 'Asansör',
                  defaultValue: false,
                  admin: { width: '34%' },
                },
              ],
            },
            {
              name: 'ozellikler',
              type: 'array',
              label: 'Öne çıkan özellikler',
              labels: { singular: 'Özellik', plural: 'Özellikler' },
              admin: {
                description: 'Örn: "Otoparklı", "Site içerisinde", "Güneybatı cephe"',
              },
              fields: [{ name: 'metin', type: 'text', label: 'Özellik', required: true }],
            },
          ],
        },

        {
          label: 'Medya',
          description:
            'Videolar sunucuda barındırılmaz; CDN (Bunny Stream) üzerinden yayınlanır. ' +
            'Video hesabı açılana kadar bu alanlar boş kalabilir — sayfa kırılmaz.',
          fields: [
            {
              name: 'gorseller',
              type: 'array',
              label: 'Fotoğraflar',
              labels: { singular: 'Fotoğraf', plural: 'Fotoğraflar' },
              admin: {
                description: 'İlk fotoğraf kapak olarak kullanılır.',
                /**
                 * ⚠️ PAYLOAD'IN DİZİ ARAYÜZÜ DEĞİŞTİRİLDİ — VERİ MODELİ DEĞİL.
                 *
                 * Varsayılan arayüzde her fotoğraf için "Satır ekle → çekmece
                 * aç → dosya seç → çekmece kapat" gerekiyordu; yirmi
                 * fotoğraflı bir ilan için bu yol yirmi kez yürünüyordu ve
                 * sürükle-bırak, çoklu seçim, toplu silme, görünür kapak
                 * işareti yoktu. Sihirbazda (yeni ilan) bunların hepsi vardı.
                 *
                 * Yerine konan bileşen sihirbazın TA KENDİSİ
                 * (`components/medya/GorselYukleyici.tsx`); köprü
                 * `GorselAlani` yalnızca onu Payload'ın form durumuna
                 * bağlıyor. İkinci bir yükleme yolu YOK.
                 *
                 * ⚠️ Satırların şekli (`{ gorsel: medya }`) aynı kaldı: göç
                 * gerekmedi, site tarafı aynen okuyor.
                 */
                components: { Field: '@/components/medya/GorselAlani#default' },
              },
              fields: [
                {
                  name: 'gorsel',
                  type: 'upload',
                  relationTo: 'medya',
                  label: 'Görsel',
                  required: true,
                },
              ],
            },
            {
              name: 'katPlani',
              type: 'upload',
              relationTo: 'medya',
              label: 'Kat planı',
            },
            ...videoAlanlari('ilan'),
            ...turAlanlari('ilan'),
          ],
        },

        {
          label: 'Belgeler',
          description:
            'EİDS yetkilendirmesi, yönetmeliğin gerektirdiği sözleşme ve belgeleri düzenleme ' +
            'zorunluluğunu ortadan kaldırmaz. Belgeler yalnızca panelde görünür, siteye çıkmaz.',
          fields: [
            {
              name: 'yetkilendirmeSozlesmesi',
              type: 'upload',
              relationTo: 'medya',
              label: 'Yetkilendirme sözleşmesi',
            },
            {
              name: 'gostermeBelgesi',
              type: 'upload',
              relationTo: 'medya',
              label: 'Taşınmaz gösterme belgesi',
            },
            {
              name: 'belgeNotu',
              type: 'textarea',
              label: 'Belge notları',
            },
          ],
        },

        {
          label: 'Uyan talepler',
          description:
            'Bu ilana uyabilecek AÇIK talepler. Sıralamadır, karar değil — buradan otomatik ' +
            'hiçbir mesaj gitmez. Kazanıldı ve kaybedildi durumundaki kayıtlar havuza girmez.',
          fields: [
            {
              name: 'uyanTalepler',
              type: 'ui',
              admin: {
                components: {
                  Field: '@/components/panel/IlanEslesmeleri#default',
                },
              },
            },
          ],
        },
      ],
    },
  ],
}
