'use server'

import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { headers } from 'next/headers'

import config from '@payload-config'
import { getPayload } from 'payload'

import { yoneticiMi } from '@/lib/erisim'
import { VARSAYILAN_IL, VARSAYILAN_ILCE } from '@/lib/secenekler'

/**
 * Portföy başvurusu panel eylemleri.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ ÜÇÜ DE YALNIZCA YÖNETİCİ. Danışman başvuruyu okuyor ama ne ilana
 * dönüştürebiliyor ne de karantinadaki bir fotoğrafı yayına açabiliyor:
 * ikisi de geri alınması zor, dışa dönük kararlar.
 *
 * ⚠️ OTURUM KAPISI GÖVDEDE ZORUNLU. Sunucu eylemleri panel dışından da
 * çağrılabiliyor; `yoneticiMi` kontrolü olmadan bu dosya, karantinayı
 * internete açan bir uç olurdu.
 * ─────────────────────────────────────────────────────────────────────────
 */

export interface PanelSonucu {
  basarili: boolean
  mesaj?: string
  /** Oluşan ilan kimliği — istemci oraya yönlendiriyor. */
  ilanId?: number
}

async function yoneticiOturumu() {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  return { payload, user: yoneticiMi(user) ? user : null }
}

/**
 * Başvuruyu TASLAK ilana dönüştürür.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ İKİNCİ BİR YAYIN YOLU AÇILMIYOR — ŞARTNAMENİN SERT KURALI.
 *
 * Oluşan ilan daima `taslak`. `durum` burada SABİT yazılıyor, başvurudan
 * ya da istemciden okunmuyor: portföy sihirbazındaki kuralın aynısı.
 * EİDS alanları boş kaldığı için `eidsYayinEngeli` kancası yayını zaten
 * engelliyor — ama "zaten engelliyor" bir gerekçe değil; iki kapı
 * birbirinin yerine geçmiyor, üstüne biniyor.
 *
 * ⚠️ `overrideAccess: false` ve gerçek kullanıcı geçiliyor: ilan
 * koleksiyonunun bütün kancaları (EİDS, hesaplanan alanlar, onay akışı)
 * aynen çalışıyor. `true` geçmek, bu yolu kancaların görmediği bir arka
 * kapıya çevirirdi.
 *
 * ⚠️ İKİNCİ KEZ ÇAĞRILAMAZ. Başvuruda zaten bir ilan varsa yenisi
 * üretilmiyor: iki taslak ilan, hangisinin gerçek olduğu sorulamayan bir
 * çift kayıt demekti.
 *
 * ⚠️ FOTOĞRAFLAR TAŞINMIYOR. Karantinadaki dosya, yönetici tek tek
 * onaylamadan kütüphaneye girmiyor; ilana otomatik bağlamak karantinanın
 * tamamını anlamsızlaştırırdı.
 * ─────────────────────────────────────────────────────────────────────────
 */
export async function basvuruyuIlanaDonustur(basvuruId: number): Promise<PanelSonucu> {
  const { payload, user } = await yoneticiOturumu()
  if (!user) return { basarili: false, mesaj: 'Bu işlem yalnızca yöneticilere açık.' }

  try {
    const basvuru = await payload.findByID({
      collection: 'portfoy-basvurulari',
      id: basvuruId,
      depth: 1,
      overrideAccess: true,
    })

    if (!basvuru) return { basarili: false, mesaj: 'Başvuru bulunamadı.' }

    const mevcutIlan = basvuru.olusanIlan
    if (mevcutIlan !== null && mevcutIlan !== undefined) {
      const id = typeof mevcutIlan === 'object' ? Number(mevcutIlan.id) : Number(mevcutIlan)
      return {
        basarili: false,
        mesaj: `Bu başvuru için zaten bir ilan var (#${id}). İkinci bir taslak üretilmedi.`,
        ilanId: Number.isFinite(id) ? id : undefined,
      }
    }

    const mahalle = basvuru.mahalle
    const mahalleId =
      mahalle === null || mahalle === undefined
        ? null
        : typeof mahalle === 'object'
          ? Number(mahalle.id)
          : Number(mahalle)

    /**
     * ⚠️ MAHALLE ZORUNLU — koleksiyonun kendi şartı. Mülk sahibi "listede
     * yok" yazdıysa ilan açılamıyor ve sebebi ekranda yazıyor: önce o
     * mahallenin kaydı açılmalı. Uydurma bir mahalleye bağlamak, mahalle
     * sayfalarının ve yatırım skorunun dayandığı veriyi kirletirdi.
     */
    if (mahalleId === null || !Number.isFinite(mahalleId)) {
      return {
        basarili: false,
        mesaj:
          'Başvuruda sistemde kayıtlı bir mahalle yok (mülk sahibi "listede yok" yazmış). ' +
          'İlan açmadan önce başvurudaki Mahalle alanını doldurun.',
      }
    }

    const baslik =
      typeof basvuru.baslik === 'string' && basvuru.baslik.trim() !== ''
        ? basvuru.baslik.trim()
        : /**
           * ⚠️ Başlık UYDURULMUYOR, TÜRETİLİYOR ve taslak olduğu belli
           * oluyor. "Çorlu'da harika fırsat" gibi bir metin, kontrol
           * edilmeden yayına çıkabilecek bir pazarlama cümlesi olurdu.
           */
          `[Taslak] ${typeof basvuru.ozet === 'string' ? basvuru.ozet : `Başvuru #${basvuruId}`}`

    const ilan = await payload.create({
      collection: 'ilanlar',
      data: {
        baslik,
        /**
         * ⚠️ SLUG BOŞ GÖNDERİLİYOR — `slugAlani` kancası başlıktan üretiyor
         * ve çakışmayı sayıyla çözüyor. Burada elle üretmek o mantığın
         * ikinci bir kopyası olurdu (sihirbazda da aynı karar).
         */
        slug: '',
        /**
         * ⚠️ DURUM SABİT `taslak`. Başvurudan ya da istemciden okunmuyor.
         */
        durum: 'taslak',
        tip: (basvuru.islemTuru ?? 'satilik') as 'satilik' | 'kiralik',
        kategori: (basvuru.portfoyTuru ?? 'konut') as 'konut' | 'isyeri' | 'arsa' | 'depo',
        mahalle: mahalleId,
        /**
         * ⚠️ İl ve ilçe koleksiyonda ZORUNLU ve varsayılanları var; yine
         * de açıkça geçiliyor çünkü `payload.create` tipi onları istiyor.
         * Değerler tek kaynaktan (`VARSAYILAN_IL` / `VARSAYILAN_ILCE`)
         * geliyor — elle "Tekirdağ" yazmak, bir gün değişirse iki yerde
         * ayrışacak bir sabit üretirdi.
         */
        il: VARSAYILAN_IL,
        ilce: VARSAYILAN_ILCE,
        fiyat: typeof basvuru.fiyatBeklentisi === 'number' ? basvuru.fiyatBeklentisi : undefined,
        brutM2: typeof basvuru.brutM2 === 'number' ? basvuru.brutM2 : undefined,
        netM2: typeof basvuru.netM2 === 'number' ? basvuru.netM2 : undefined,
        odaSayisi: basvuru.odaSayisi ?? undefined,
        bulunduguKat: basvuru.bulunduguKat ?? undefined,
        binaYasi: typeof basvuru.binaYasi === 'number' ? basvuru.binaYasi : undefined,
        /**
         * ─────────────────────────────────────────────────────────────
         * ⚠️ MÜLK SAHİBİNİN ADI, TELEFONU, ADRESİ VE METNİ İLANA
         *    KOPYALANMIYOR — VE BU BİR KVKK KARARI, ÜŞENGEÇLİK DEĞİL.
         *
         * `Ilanlar` koleksiyonunun okuması `yayindakileriHerkesOkur`:
         * ilan yayına alındığı an, kaydın BÜTÜN alanları oturumsuz bir
         * REST isteğiyle okunabilir hâle geliyor
         * (`/api/ilanlar?where[durum][equals]=yayinda`). Yani mülk
         * sahibinin telefonunu ya da açık adresini herhangi bir ilan
         * alanına yazmak, ilan yayınlandığı gün o veriyi internete
         * açmak demekti. Alan adının "iç not" olması hiçbir şey
         * değiştirmiyor; alan seviyesinde erişim kuralı yoksa alan
         * halka açıktır.
         *
         * Veri zaten doğru yerde duruyor: başvuru kaydında, okuması
         * oturum isteyen ve açık adresi alan seviyesinde yöneticiye
         * kilitli bir koleksiyonda. İlandan oraya `kaynakBasvuru`
         * bağıyla tek tıkla gidiliyor.
         *
         * ⚠️ Mülk sahibinin açıklaması `aciklama` alanına da KONULMUYOR:
         * o alan ilan sayfasında yayınlanıyor ve metin kontrol
         * edilmemiş bir pazarlama cümlesi, bir telefon numarası ya da
         * bir adres içerebilir. Yayın metnini Aslıhan yazıyor.
         * ─────────────────────────────────────────────────────────────
         */
        kaynakBasvuru: basvuruId,
      },
      user,
      // ⚠️ Kancalar ve erişim kuralları aynen çalışsın diye `false`.
      overrideAccess: false,
    })

    const ilanId = Number(ilan.id)

    await payload.update({
      collection: 'portfoy-basvurulari',
      id: basvuruId,
      data: {
        olusanIlan: ilanId,
        durum: 'ilana_donustu',
        notlar: [
          ...(Array.isArray(basvuru.notlar) ? basvuru.notlar : []),
          {
            tarih: new Date().toISOString(),
            metin: `Taslak ilan oluşturuldu (#${ilanId}). EİDS alanları boş; yayın engeli devrede.`,
          },
        ],
      },
      user,
      overrideAccess: false,
    })

    return {
      basarili: true,
      ilanId,
      mesaj: `Taslak ilan #${ilanId} oluşturuldu. EİDS alanları boş — yayına alınamaz.`,
    }
  } catch (hata) {
    return {
      basarili: false,
      mesaj: hata instanceof Error ? hata.message : 'İlan oluşturulamadı.',
    }
  }
}

/**
 * Karantinadaki fotoğrafı görsel kütüphanesine kopyalar.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ TAŞIMA DEĞİL KOPYALAMA. Karantina kaydı kalıyor ve
 * `kutuphaneGorseli` alanıyla kopyasına bağlanıyor: hangi fotoğrafın
 * mülk sahibinden geldiği, ilan yayınlandıktan sonra da izlenebilmeli.
 * Bir fotoğrafın kaynağı sorulduğunda cevabın "silindi" olması kabul
 * edilemez.
 *
 * ⚠️ DOSYA DİSKTEN OKUNUYOR, URL'DEN DEĞİL. Karantina koleksiyonunun
 * okuması oturum istiyor; kendi sunucumuza HTTP isteği atmak hem
 * gereksiz bir tur hem de o oturumu taşımak zorunda kalmak demekti.
 *
 * ⚠️ İKİNCİ KEZ ÇAĞRILAMAZ: zaten kütüphanede olan fotoğraf yeniden
 * kopyalanmıyor. Aksi hâlde her tıklama kütüphaneye bir kopya daha
 * eklerdi.
 * ─────────────────────────────────────────────────────────────────────────
 */
export async function fotografiKutuphaneyeAl(gorselId: number): Promise<PanelSonucu> {
  const { payload, user } = await yoneticiOturumu()
  if (!user) return { basarili: false, mesaj: 'Bu işlem yalnızca yöneticilere açık.' }

  try {
    const kayit = await payload.findByID({
      collection: 'basvuru-gorselleri',
      id: gorselId,
      depth: 0,
      overrideAccess: true,
    })

    if (!kayit) return { basarili: false, mesaj: 'Fotoğraf bulunamadı.' }
    if (kayit.kutuphaneGorseli !== null && kayit.kutuphaneGorseli !== undefined) {
      return { basarili: false, mesaj: 'Bu fotoğraf zaten kütüphanede.' }
    }
    if (typeof kayit.filename !== 'string' || kayit.filename === '') {
      return { basarili: false, mesaj: 'Dosya adı okunamadı.' }
    }

    /**
     * ⚠️ Dizin koleksiyonun yapılandırmasıyla AYNI yerden türetiliyor.
     * İki yerde ayrı yazılsaydı, dizin değiştiğinde biri güncellenir ve
     * bu eylem sessizce "dosya bulunamadı" demeye başlardı.
     */
    const dizin = `${process.env.MEDYA_DIZINI ?? 'medya'}/karantina`
    const veri = await readFile(path.join(dizin, kayit.filename))

    const kutuphane = await payload.create({
      collection: 'medya',
      data: {
        /**
         * ⚠️ ALT METİN BOŞ GÖNDERİLİYOR. `medya` kancası onu dosya
         * adından türetip `altOtomatik` işaretliyor ve panel bildirim
         * şeridi kaç görselin gerçek metne ihtiyacı olduğunu sayıyor.
         * Buradan uydurma bir alt metin yazmak, erişilebilirlik borcunu
         * görünmez kılardı.
         */
        alt: '',
      },
      file: {
        data: veri,
        mimetype: typeof kayit.mimeType === 'string' ? kayit.mimeType : 'image/jpeg',
        name: kayit.filename,
        size: veri.byteLength,
      },
      user,
      overrideAccess: false,
    })

    await payload.update({
      collection: 'basvuru-gorselleri',
      id: gorselId,
      data: { durum: 'kutuphaneye_alindi', kutuphaneGorseli: Number(kutuphane.id) },
      user,
      overrideAccess: false,
    })

    return {
      basarili: true,
      mesaj: 'Fotoğraf kütüphaneye alındı. İlanın Medya sekmesinden ekleyebilirsiniz.',
    }
  } catch (hata) {
    return {
      basarili: false,
      mesaj: hata instanceof Error ? hata.message : 'Fotoğraf kütüphaneye alınamadı.',
    }
  }
}

/** Karantinadaki fotoğrafı reddeder — dosya durur, durumu değişir. */
export async function fotografiReddet(gorselId: number): Promise<PanelSonucu> {
  const { payload, user } = await yoneticiOturumu()
  if (!user) return { basarili: false, mesaj: 'Bu işlem yalnızca yöneticilere açık.' }

  try {
    await payload.update({
      collection: 'basvuru-gorselleri',
      id: gorselId,
      data: { durum: 'reddedildi' },
      user,
      overrideAccess: false,
    })
    /**
     * ⚠️ DOSYA SİLİNMİYOR, DURUM DEĞİŞİYOR. Silme yalnızca yöneticide ve
     * geri alınamıyor; "reddedildi" işareti kararı kaydediyor ve dosya
     * saklama süresi dolduğunda başvuruyla birlikte gidiyor.
     */
    return { basarili: true, mesaj: 'Fotoğraf reddedildi. Siteye çıkmayacak.' }
  } catch (hata) {
    return {
      basarili: false,
      mesaj: hata instanceof Error ? hata.message : 'İşlem tamamlanamadı.',
    }
  }
}
