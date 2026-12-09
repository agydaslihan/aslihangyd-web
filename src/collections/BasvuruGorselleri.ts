import type { CollectionConfig } from 'payload'

import { herkesOlusturur, kimseOkuyamaz, yalnizcaPanel, yalnizcaYoneticiSiler } from '@/lib/erisim'

/**
 * Başvuru fotoğrafları — KARANTİNA.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ BU KOLEKSİYON `medya` DEĞİL VE OLMAMALI.
 *
 * `medya` koleksiyonunun okuması HERKESE AÇIK (`herkesOkur`) — olmak
 * zorunda, sitenin bütün görselleri oradan servis ediliyor. Anonim bir
 * ziyaretçinin yüklediği dosyayı oraya koymak, onu yüklendiği saniyede
 * internete açmak demekti: içeriğine kimsenin bakmadığı, mülk sahibinin
 * evinin içini gösteren bir dosya, tahmin edilebilir bir adreste.
 *
 * Buradaki okuma `yalnizcaPanel`. Payload'ın dosya ucu
 * (`/api/basvuru-gorselleri/file/<ad>`) koleksiyonun `read` kuralını
 * UYGULUYOR (`payload/dist/uploads/endpoints/getFile.js` →
 * `checkFileAccess`), yani oturumsuz istek dosyayı alamıyor.
 *
 * ⚠️ DOSYA STATİK BİR KÖKTEN SERVİS EDİLMİYOR. Baytlar Docker biriminde
 * (`/uygulama/medya/karantina`) duruyor ve yalnızca Node rota
 * işleyicisinden geçerek çıkıyor. Web sunucusunun (Caddy) doğrudan
 * eriştiği bir dizin değil — yani "çalıştırılabilir yoldan servis
 * edilmesin" şartı dizin izniyle değil MİMARİYLE sağlanıyor.
 *
 * ⚠️ TÜREV BOYUT ÜRETİLMİYOR (`imageSizes` yok). Karantinadaki dosya
 * siteye çıkmıyor; türev üretmek, onaylanmayacak bir dosya için dört kez
 * yeniden kodlama ve dört kat disk demekti. Türevler kütüphaneye
 * geçtiğinde `medya` koleksiyonunda üretiliyor.
 *
 * ⚠️ `mimeTypes` BURADA TEK BAŞINA KORUMA DEĞİL. Payload bu listeyi
 * istemcinin BEYAN ETTİĞİ türle karşılaştırıyor ve o beyan serbest metin.
 * Gerçek kapı yükleme eyleminde: baytların imzası okunuyor
 * (`lib/medya/imzaTur.ts`) ve dosya yeniden kodlanıyor
 * (`lib/medya/exif.ts`). Liste yine duruyor — iki kat zarar vermez.
 * ─────────────────────────────────────────────────────────────────────────
 */
export const BasvuruGorselleri: CollectionConfig = {
  slug: 'basvuru-gorselleri',

  labels: { singular: 'Başvuru fotoğrafı', plural: 'Başvuru fotoğrafları' },

  access: {
    /**
     * ⚠️ Oluşturma herkese açık ÇÜNKÜ yükleyen anonim ziyaretçi. Ama
     * kapı burada değil: yükleme eylemi imzalı bir bilet istiyor ve bilet
     * yalnızca Turnstile geçmiş bir form gönderiminden sonra üretiliyor
     * (`lib/basvuru/izin.ts`). Doğrudan REST ile `create` denemesi
     * dosyasız ve başvurusuz bir kayıt üretir; `basvuru` alanı zorunlu
     * olduğu için o da reddedilir.
     */
    create: herkesOlusturur,
    read: kimseOkuyamaz,
    update: yalnizcaPanel,
    delete: yalnizcaYoneticiSiler,
  },

  admin: {
    group: 'CRM',
    useAsTitle: 'gonderilenAd',
    defaultColumns: ['gonderilenAd', 'basvuru', 'durum', 'createdAt'],
    description:
      '⚠️ KARANTİNA. Mülk sahibinin gönderdiği fotoğraflar. Siteye ÇIKMAZ; yönetici ' +
      'onaylayınca görsel kütüphanesine kopyalanır. EXIF (GPS dâhil) yükleme anında ' +
      'temizlenmiştir.',
    hidden: ({ user }) => (user as { rol?: string } | null)?.rol !== 'yonetici',
  },

  upload: {
    /**
     * ⚠️ `medya` ALTINDA AYRI BİR DİZİN — yeni bir ortam değişkeni
     * eklenmedi. Yalıtımı sağlayan şey dizin değil ERİŞİM KURALI; dizin
     * yalnızca karantina baytlarını kütüphane baytlarından ayrı tutuyor
     * ki elle bakan insan ikisini karıştırmasın.
     */
    staticDir: `${process.env.MEDYA_DIZINI ?? 'medya'}/karantina`,
    mimeTypes: ['image/jpeg'],
    // Karantinada türev üretilmiyor — gerekçe yukarıda.
    imageSizes: [],
  },

  fields: [
    {
      name: 'basvuru',
      type: 'relationship',
      relationTo: 'portfoy-basvurulari',
      label: 'Başvuru',
      required: true,
      index: true,
      admin: {
        description: 'Fotoğrafın ait olduğu başvuru. Bağsız fotoğraf kaydı oluşmaz.',
      },
    },
    {
      name: 'durum',
      type: 'select',
      label: 'Karantina durumu',
      required: true,
      defaultValue: 'karantina',
      index: true,
      options: [
        { value: 'karantina', label: 'Karantinada (siteye çıkmaz)' },
        { value: 'kutuphaneye_alindi', label: 'Kütüphaneye alındı' },
        { value: 'reddedildi', label: 'Reddedildi' },
      ],
      admin: { position: 'sidebar' },
    },
    {
      name: 'kutuphaneGorseli',
      type: 'relationship',
      relationTo: 'medya',
      label: 'Kütüphanedeki kopyası',
      admin: {
        position: 'sidebar',
        readOnly: true,
        description:
          'Onaylandığında oluşan `medya` kaydı. ⚠️ Karantina kaydı SİLİNMİYOR: hangi ' +
          'fotoğrafın mülk sahibinden geldiği, ilan yayınlandıktan sonra da ' +
          'izlenebilir kalmalı.',
      },
    },
    {
      name: 'gonderilenAd',
      type: 'text',
      label: 'Mülk sahibinin gönderdiği dosya adı',
      admin: {
        readOnly: true,
        description:
          '⚠️ Yalnızca panelde görünür; dosya diskte rastgele bir adla duruyor. Mülk ' +
          'sahibi "mutfak.jpg gönderdim" dediğinde eşleştirebilmek için saklanıyor.',
      },
    },
    {
      name: 'islemNotu',
      type: 'text',
      label: 'Yükleme işlem notu',
      admin: {
        readOnly: true,
        description:
          'Yeniden kodlama ve temizlik özeti. "EXIF/XMP/IPTC temizlendi" ibaresi, GPS ' +
          'verisinin bu dosyada bulunduğunu ve atıldığını gösterir.',
      },
    },
  ],

  timestamps: true,
}
