import sharp from 'sharp'
import { describe, expect, it } from 'vitest'

import { AZAMI_KENAR, gorseliTemizle, metadataOku } from './exif'
import { imzadanTur, kabulEdilirMi, redGerekcesi } from './imzaTur'

/**
 * EXIF temizliği — ÖLÇÜLEREK, İDDİA EDİLEREK DEĞİL.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ BU TESTİN VAR OLMA SEBEBİ: "GPS TEMİZLENDİ" BİR CÜMLE DEĞİL, BİR
 *    ÖLÇÜM OLMAK ZORUNDA.
 *
 * Mülk sahibinin telefonundan gelen fotoğraf, evinin kapı önüne kadar
 * koordinatını taşıyor. Formda ziyaretçiye "konum bilgisi siliniyor"
 * yazıyoruz — bu bir taahhüt. Taahhüdü doğrulamanın tek yolu, GERÇEK
 * EXIF'li bir görsel üretip temizlikten geçirdikten sonra metadata'yı
 * tekrar OKUMAK ve boş bulmak.
 *
 * Kaynağa bakan bir test ("`withMetadata` çağrılmıyor") burada yetmezdi:
 * `sharp` sürümü metadata davranışını değiştirse test yeşil kalır,
 * fotoğraflar GPS taşımaya devam ederdi.
 * ─────────────────────────────────────────────────────────────────────────
 */

/** GPS ve cihaz bilgisi gömülü gerçek bir JPEG üretir. */
async function gpsliJpeg(genislik = 60, yukseklik = 40): Promise<Buffer> {
  return (
    sharp({ create: { width: genislik, height: yukseklik, channels: 3, background: '#47a' } })
      /**
       * ⚠️ GPS `IFD3`E YAZILIYOR — `sharp`ın `Exif` tipi yalnızca
       * `IFD0`–`IFD3` anahtarlarını tanıyor ve GPS IFD'si libvips
       * adlandırmasında üçüncü sıradaki. `GPS:` diye bir anahtar
       * TypeScript'te yok; uydurmak derlemeyi kırıyordu.
       */
      .withExif({
        IFD0: { Make: 'Apple', Model: 'iPhone 15 Pro' },
        IFD3: {
          GPSLatitudeRef: 'N',
          GPSLatitude: '41/1 8/1 56/1',
          GPSLongitudeRef: 'E',
          GPSLongitude: '27/1 47/1 58/1',
        },
      })
      .jpeg()
      .toBuffer()
  )
}

describe('EXIF temizliği', () => {
  it('girdide GPS GERÇEKTEN var — test kendi varsayımını doğruluyor', async () => {
    /**
     * ⚠️ BU İDDİA ÖNCE GELİYOR VE ŞART. Girdi EXIF'siz üretilmiş olsaydı
     * aşağıdaki "temizlendi" iddiası hiçbir şey kanıtlamadan geçerdi —
     * sessizce hiçbir şey ölçmeyen bir test de "geçer".
     */
    const girdi = await metadataOku(await gpsliJpeg())
    expect(girdi.exif).toBe(true)
  })

  it('çıktıda EXIF, XMP ve IPTC YOK', async () => {
    const sonuc = await gorseliTemizle(await gpsliJpeg(), 'image/jpeg')
    expect('hata' in sonuc, 'hata' in sonuc ? sonuc.hata : '').toBe(false)
    if ('hata' in sonuc) return

    const cikti = await metadataOku(sonuc.veri)
    expect(cikti.exif).toBe(false)
    expect(cikti.xmp).toBe(false)
    expect(cikti.iptc).toBe(false)
  })

  it('temizlik notu GPS bulunduğunu SÖYLÜYOR', async () => {
    /**
     * ⚠️ Panelde "bu dosyada veri vardı ve atıldı" bilgisi görünüyor.
     * Sessiz bir temizlik, yöneticinin riskin varlığını hiç fark
     * etmemesi demekti.
     */
    const sonuc = await gorseliTemizle(await gpsliJpeg(), 'image/jpeg')
    if ('hata' in sonuc) throw new Error(sonuc.hata)
    expect(sonuc.not).toContain('EXIF/XMP/IPTC temizlendi')
  })

  it('EXIF taşımayan görselde temizlik notu bunu YAZMIYOR', async () => {
    const sade = await sharp({
      create: { width: 20, height: 20, channels: 3, background: '#fff' },
    })
      .jpeg()
      .toBuffer()
    const sonuc = await gorseliTemizle(sade, 'image/jpeg')
    if ('hata' in sonuc) throw new Error(sonuc.hata)
    expect(sonuc.not).not.toContain('EXIF')
  })

  it('PNG ve WebP girdileri JPEG olarak çıkıyor', async () => {
    for (const bicim of ['png', 'webp'] as const) {
      const girdi = await sharp({
        create: { width: 30, height: 30, channels: 3, background: '#abc' },
      })
        [bicim]()
        .toBuffer()

      const sonuc = await gorseliTemizle(girdi, `image/${bicim}`)
      if ('hata' in sonuc) throw new Error(`${bicim}: ${sonuc.hata}`)
      expect(sonuc.mimetype, bicim).toBe('image/jpeg')
      expect(imzadanTur(sonuc.veri), bicim).toBe('image/jpeg')
      expect(sonuc.not, bicim).toContain('image/jpeg')
    }
  })

  it('uzun kenar sınıra indiriliyor, küçük görsel BÜYÜTÜLMÜYOR', async () => {
    const buyuk = await sharp({
      create: { width: 4000, height: 3000, channels: 3, background: '#135' },
    })
      .jpeg()
      .toBuffer()
    const sonuc = await gorseliTemizle(buyuk, 'image/jpeg')
    if ('hata' in sonuc) throw new Error(sonuc.hata)
    const olcu = await metadataOku(sonuc.veri)
    expect(olcu.genislik).toBe(AZAMI_KENAR)

    // ⚠️ `withoutEnlargement`: küçük fotoğrafı büyütmek, olmayan ayrıntıyı
    // varmış gibi göstermek olurdu.
    const kucuk = await gorseliTemizle(await gpsliJpeg(50, 40), 'image/jpeg')
    if ('hata' in kucuk) throw new Error(kucuk.hata)
    expect((await metadataOku(kucuk.veri)).genislik).toBe(50)
  })

  it('YÖN bilgisi piksele taşınıyor — görsel yatık kalmıyor', async () => {
    /**
     * ⚠️ EXIF silinirken `Orientation` da gidiyor. `rotate()` olmadan yan
     * çekilmiş fotoğraflar yatık görünürdü: temizlik, çalışan bir
     * özelliği bozardı.
     *
     * Ölçüm: 90° döndürülmüş olarak işaretlenmiş 60×40 bir görsel,
     * temizlikten 40×60 olarak çıkmalı.
     */
    /**
     * ⚠️ FİKSTÜR `withMetadata({ orientation })` İLE KURULUYOR,
     * `withExif` İLE DEĞİL — ölçülerek bulundu.
     *
     * `withExif({ IFD0: { Orientation: '6' } })` yazıldığında `sharp` o
     * alanı yazmıyor: çıktının `orientation` değeri 1 olarak okunuyor ve
     * test, ÜRETİM KODU DOĞRU ÇALIŞTIĞI HÂLDE kırılıyordu. Yani hata
     * testin fikstüründeydi, temizlikte değil.
     */
    const dondurulmus = await sharp({
      create: { width: 60, height: 40, channels: 3, background: '#2a6' },
    })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer()

    // ⚠️ Fikstürün gerçekten 6 taşıdığı doğrulanıyor; taşımazsa aşağıdaki
    // iddia hiçbir şey kanıtlamadan geçerdi.
    expect((await sharp(dondurulmus).metadata()).orientation).toBe(6)

    const sonuc = await gorseliTemizle(dondurulmus, 'image/jpeg')
    if ('hata' in sonuc) throw new Error(sonuc.hata)
    const olcu = await metadataOku(sonuc.veri)
    expect(olcu.genislik).toBe(40)
    expect(olcu.yukseklik).toBe(60)
  })

  it('poliglot dosya yeniden kodlamayla TEMİZLENİYOR', async () => {
    /**
     * ⚠️ Görselin arkasına eklenmiş bir yük (ZIP arşivi, betik) imza
     * süzgecinden GEÇER — başlık gerçekten JPEG. Onu yakalayan şey
     * yeniden kodlama: çıktı yalnızca piksellerden üretiliyor, eklenen
     * baytlar çıktıya hiç girmiyor.
     */
    const taban = await gpsliJpeg()
    const yuk = Buffer.from('PK\u0003\u0004ZARARLI_YUK_BURADA', 'utf8')
    const poliglot = Buffer.concat([taban, yuk])

    expect(poliglot.includes('ZARARLI_YUK_BURADA')).toBe(true)

    const sonuc = await gorseliTemizle(poliglot, 'image/jpeg')
    if ('hata' in sonuc) throw new Error(sonuc.hata)
    expect(sonuc.veri.includes('ZARARLI_YUK_BURADA')).toBe(false)
  })

  it('görsel olmayan dosya REDDEDİLİYOR', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>', 'utf8')
    const sonuc = await gorseliTemizle(svg, 'image/svg+xml')
    expect('hata' in sonuc).toBe(true)

    const metin = Buffer.from('bu bir fotoğraf değil', 'utf8')
    expect('hata' in (await gorseliTemizle(metin, 'image/jpeg'))).toBe(true)
  })

  it('beyan edilen tür YALAN söylerse içerik kazanıyor', async () => {
    /**
     * ⚠️ `curl -F "dosya=@kabuk.php;type=image/jpeg"` tek satır. Beyana
     * bakan bir süzgeç hiçbir şey söylemez.
     */
    const php = Buffer.from('<?php system($_GET["c"]); ?>', 'utf8')
    const sonuc = await gorseliTemizle(php, 'image/jpeg')
    expect('hata' in sonuc).toBe(true)
  })
})

describe('imzadan tür tanıma', () => {
  it('gerçek baytlardan JPEG, PNG, WebP ve AVIF tanınıyor', async () => {
    const taban = { width: 16, height: 16, channels: 3 as const, background: '#888' }
    const beklenenler: [string, string][] = [
      ['jpeg', 'image/jpeg'],
      ['png', 'image/png'],
      ['webp', 'image/webp'],
      ['avif', 'image/avif'],
    ]

    for (const [bicim, tur] of beklenenler) {
      const veri = await sharp({ create: taban })[bicim as 'jpeg']().toBuffer()
      expect(imzadanTur(veri), bicim).toBe(tur)
      expect(kabulEdilirMi(imzadanTur(veri)), bicim).toBe(true)
    }
  })

  it('HEIC tanınıyor ama KABUL EDİLMİYOR — ve mesaj ne yapılacağını söylüyor', () => {
    /**
     * ─────────────────────────────────────────────────────────────────
     * ⚠️ ŞARTNAMEDEN BİLİNÇLİ SAPMANIN TESTİ.
     *
     * Şartname HEIC istiyor. Kurulu `sharp` 0.34.4 / libvips 8.17.2
     * ikilisinde HEIF kapsayıcısının yalnızca AVIF kodeği okunabiliyor
     * (`sharp.format.heif.input.fileSuffix` → `['.avif']`); Apple'ın
     * HEIC'i HEVC kullanıyor ve HEVC kod çözücüsü yok.
     *
     * Kabul etmek, "GPS temizlendi" diyemeyeceğimiz bir dosyayı diske
     * yazmak olurdu. Aşağıdaki iddia o kararı kilitliyor — ve bir gün
     * libvips HEVC ile derlenirse kararın yeniden düşünülmesi gerektiğini
     * de söylüyor.
     * ─────────────────────────────────────────────────────────────────
     */
    expect(sharp.format.heif.input.fileSuffix).not.toContain('.heic')

    // `ftyp` + `heic` markası taşıyan asgari bir kapsayıcı başlığı.
    const heic = Buffer.concat([
      Buffer.from([0, 0, 0, 0x18]),
      Buffer.from('ftypheic', 'ascii'),
      Buffer.alloc(16),
    ])
    expect(imzadanTur(heic)).toBe('image/heic')
    expect(kabulEdilirMi(imzadanTur(heic))).toBe(false)
    // Mesaj NE YAPILACAĞINI söylüyor, "desteklenmiyor" demiyor.
    expect(redGerekcesi('image/heic')).toContain('En Uyumlu')
  })

  it('SVG ve HTML reddediliyor — boşlukla atlatılamıyor', () => {
    expect(imzadanTur(Buffer.from('<svg ', 'utf8'))).toBe('image/svg+xml')
    expect(imzadanTur(Buffer.from('   <svg ', 'utf8'))).toBe('image/svg+xml')
    expect(imzadanTur(Buffer.from('<?xml version="1.0"?><svg', 'utf8'))).toBe('image/svg+xml')
    expect(imzadanTur(Buffer.from('<!DOCTYPE html>', 'utf8'))).toBe('text/html')
    for (const ham of ['<svg ', '   <svg ', '<!DOCTYPE html>']) {
      expect(kabulEdilirMi(imzadanTur(Buffer.from(ham, 'utf8'))), ham).toBe(false)
    }
  })

  it('tanınmayan dosya `null` dönüyor ve reddediliyor', () => {
    expect(imzadanTur(Buffer.from([1, 2, 3, 4, 5, 6, 7, 8]))).toBeNull()
    expect(kabulEdilirMi(null)).toBe(false)
    expect(redGerekcesi(null)).toContain('türü anlaşılamadı')
  })

  it('her reddedilen tür için NE YAPILACAĞINI söyleyen bir mesaj var', () => {
    for (const tur of [
      'image/heic',
      'image/svg+xml',
      'image/gif',
      'application/pdf',
      'text/html',
      'application/zip',
      null,
    ] as const) {
      const mesaj = redGerekcesi(tur)
      expect(mesaj.length, String(tur)).toBeGreaterThan(30)
      // Her mesaj ya kabul edilen bir biçim ya bir çözüm adımı içeriyor.
      expect(/JPEG|PNG|WebP|Uyumlu/.test(mesaj), String(tur)).toBe(true)
    }
  })
})
