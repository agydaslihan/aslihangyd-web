'use client'

import Link from 'next/link'
import Script from 'next/script'
import { useActionState, useEffect, useId, useRef, useState } from 'react'
import { useFormStatus } from 'react-dom'

import { Buton } from '@/components/ui/Buton'
import { DogrulanmisIkon, UyariIkon } from '@/components/ui/Ikon'
import { AZAMI_DOSYA_BAYT, AZAMI_FOTOGRAF } from '@/lib/basvuru/izin'
import type { BasvuruDurumu } from '@/lib/basvuru/sema'
import { ILAN_TIPLERI, ODA_SAYILARI } from '@/lib/secenekler'
import { sinif } from '@/lib/sinif'

import type { FotografSonucu } from '@/app/(site)/portfoye-ekle/eylemler'

/**
 * Portföy başvuru formu — mülk sahibi kendi mülkünü sunuyor.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ ÜÇ ZORUNLU ALAN GÖRÜNÜR, GERİSİ KATLANMIŞ.
 *
 * Zorunlu üçlü (işlem türü · mahalle · iletişim) formun ilk ekranında;
 * mülk ayrıntıları "İsteğe bağlı" başlığı altında ve KAPALI açılıyor.
 * Hepsini birden göstermek, üç alanlık bir formu on dört alanlık
 * gösterirdi — dönüşümü düşüren şey alanların zorunluluğu kadar
 * GÖRÜNÜRLÜĞÜ.
 *
 * ⚠️ `<details>` KULLANILIYOR, JS DEĞİL. Katlanır bölüm tarayıcının
 * kendi öğesi: klavyeyle açılıyor, ekran okuyucu durumunu söylüyor,
 * JavaScript gelmeden önce de çalışıyor ve CLS üretmiyor.
 *
 * ⚠️ FOTOĞRAFLAR BAŞVURUDAN SONRA YÜKLENİYOR — formun içinde değil, onay
 * ekranında. Gerekçe `lib/basvuru/izin.ts` içinde: Turnstile jetonu tek
 * kullanımlık ve on dosyayı tek gövdede göndermek 80 MB demek. Yan
 * faydası daha önemli: fotoğraf yüklenemese bile başvuru kayıtlı.
 * ─────────────────────────────────────────────────────────────────────────
 */

const BASLANGIC: BasvuruDurumu = { basarili: false }

export interface MahalleSecenegi {
  slug: string
  ad: string
}

/**
 * Değerleme aracından köprüyle gelen ön değerler.
 *
 * ⚠️ Hepsi GİRDİ. Tahmini değer taşınmıyor; gerekçe sayfa bileşeninde.
 */
export interface BaslangicDegerleri {
  mahalle: string
  brutM2: string
  bulunduguKat: string
  binaYasi: string
}

export function PortfoyBasvuruFormu({
  eylem,
  fotografEylemi,
  mahalleler,
  baslangic,
  turnstileSiteAnahtari,
  yetkiBelgesiNo,
  yanitSuresi,
  whatsappAdresi,
}: {
  eylem: (oncekiDurum: BasvuruDurumu, form: FormData) => Promise<BasvuruDurumu>
  fotografEylemi: (form: FormData) => Promise<FotografSonucu>
  mahalleler: readonly MahalleSecenegi[]
  baslangic: BaslangicDegerleri
  /** Boşsa Turnstile widget'ı hiç render edilmez. */
  turnstileSiteAnahtari: string
  /** Boşsa rozet gösterilmez — uydurma belge numarası yazılmaz. */
  yetkiBelgesiNo: string
  /** Boşsa süre vaadi hiç gösterilmez (panelden yazılıyor). */
  yanitSuresi: string
  whatsappAdresi: string | null
}) {
  const [durum, gonder] = useActionState(eylem, BASLANGIC)
  const ozetRef = useRef<HTMLDivElement>(null)
  /**
   * ⚠️ Köprüden mahalle geldiyse "listede yok" kutusu KAPALI başlıyor.
   * Varsayılan `false` bırakılsaydı, değerlemeden gelen ziyaretçi
   * mahallesi seçili hâldeyken bir de boş bir "yer adı" kutusu görürdü.
   */
  const [listeDisi, setListeDisi] = useState(false)

  /**
   * ⚠️ AYRINTI BÖLÜMÜ KÖPRÜDEN VERİ GELDİYSE AÇIK BAŞLIYOR.
   *
   * Kapalı kalsaydı ziyaretçi, değerlemede yazdığı m² ve kat değerlerinin
   * taşındığını GÖRMEZDİ — köprünün bütün faydası görünmez bir ayrıntı
   * olurdu ve "her şeyi yeniden yazmam gerekiyor" izlenimi kalırdı.
   */
  const koprudenGeldi =
    baslangic.brutM2 !== '' || baslangic.bulunduguKat !== '' || baslangic.binaYasi !== ''

  useEffect(() => {
    if (durum.hatalar || durum.genelHata) ozetRef.current?.focus()
  }, [durum])

  if (durum.basarili) {
    return (
      <OnayEkrani
        durum={durum}
        fotografEylemi={fotografEylemi}
        yetkiBelgesiNo={yetkiBelgesiNo}
        yanitSuresi={yanitSuresi}
        whatsappAdresi={whatsappAdresi}
      />
    )
  }

  return (
    <form action={gonder} className="flex flex-col gap-5" noValidate>
      {durum.genelHata ? (
        <div
          ref={ozetRef}
          tabIndex={-1}
          role="alert"
          className="bg-hata-zemin text-hata rounded-kart text-govde-kucuk flex items-start gap-2 p-4"
        >
          <UyariIkon width={16} height={16} className="mt-0.5 shrink-0" />
          <span>{durum.genelHata}</span>
        </div>
      ) : null}

      {/* ── Zorunlu üçlü ─────────────────────────────────────────────── */}

      <Alan etiket="Ne yapmak istiyorsunuz?" ad="islemTuru" hata={durum.hatalar?.islemTuru} zorunlu>
        {(ozellikler) => (
          <select defaultValue="" {...ozellikler}>
            <option value="" disabled>
              Seçiniz
            </option>
            {ILAN_TIPLERI.map((secenek) => (
              <option key={secenek.value} value={secenek.value}>
                {secenek.value === 'satilik' ? 'Satmak istiyorum' : 'Kiraya vermek istiyorum'}
              </option>
            ))}
          </select>
        )}
      </Alan>

      <Alan
        etiket="Taşınmaz hangi mahallede?"
        ad="mahalle"
        hata={durum.hatalar?.mahalle}
        zorunlu
        ipucu="Listede yoksa aşağıdaki kutuya yazabilirsiniz — Ergene, Çerkezköy ve çevresi de olur."
      >
        {(ozellikler) => (
          <select
            defaultValue={baslangic.mahalle}
            {...ozellikler}
            onChange={(olay) => setListeDisi(olay.target.value === '')}
          >
            <option value="">Listede yok / başka yer</option>
            {mahalleler.map((mahalle) => (
              <option key={mahalle.slug} value={mahalle.slug}>
                {mahalle.ad}
              </option>
            ))}
          </select>
        )}
      </Alan>

      {/*
        ⚠️ "Listede yok" kutusu yalnızca gerektiğinde görünüyor ama
        KALDIRILMIYOR — `hidden` ile saklanıyor. Kaldırılsaydı sunucu
        hatası döndüğünde yazılan değer kaybolurdu.
      */}
      <div hidden={!listeDisi}>
        <Alan
          etiket="Yer adı"
          ad="mahalleDisi"
          hata={durum.hatalar?.mahalleDisi}
          ipucu="Mahalle, köy ya da ilçe adı."
        >
          {(ozellikler) => <input type="text" {...ozellikler} />}
        </Alan>
      </div>

      <Alan etiket="Adınız" ad="adSoyad" hata={durum.hatalar?.adSoyad} zorunlu>
        {(ozellikler) => <input type="text" autoComplete="name" {...ozellikler} />}
      </Alan>

      <div className="grid gap-5 sm:grid-cols-2">
        <Alan
          etiket="Telefon"
          ad="telefon"
          hata={durum.hatalar?.telefon}
          ipucu="Telefon ya da e-postadan biri yeterli."
        >
          {(ozellikler) => (
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="05XX XXX XX XX"
              {...ozellikler}
            />
          )}
        </Alan>

        <Alan etiket="E-posta" ad="eposta" hata={durum.hatalar?.eposta}>
          {(ozellikler) => <input type="email" autoComplete="email" {...ozellikler} />}
        </Alan>
      </div>

      {/* ── İsteğe bağlı ayrıntılar ──────────────────────────────────── */}

      <details open={koprudenGeldi} className="rounded-kart border-kenar border-[0.5px] px-4 py-3">
        <summary className="text-govde-kucuk min-h-11 cursor-pointer font-medium leading-[2.75rem]">
          Mülk hakkında bilgi eklemek ister misiniz?
          <span className="text-metin-3 font-normal"> (isteğe bağlı)</span>
        </summary>

        <p className="text-metin-2 text-mikro olcu mt-1 mb-4">
          {koprudenGeldi
            ? 'Değerleme aracında yazdıklarınızı buraya taşıdık. Düzeltebilir ya da ' +
              'boş bırakabilirsiniz.'
            : 'Hiçbiri zorunlu değil — bilmediğiniz alanları boş bırakın, gerisini ' +
              'görüşmede konuşuruz.'}
        </p>

        <div className="flex flex-col gap-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Alan etiket="Portföy türü" ad="portfoyTuru" hata={durum.hatalar?.portfoyTuru}>
              {(ozellikler) => (
                <select defaultValue="" {...ozellikler}>
                  <option value="">Belirtmek istemiyorum</option>
                  <option value="konut">Konut</option>
                  <option value="isyeri">İş yeri</option>
                  <option value="arsa">Arsa</option>
                  <option value="depo">Depo</option>
                </select>
              )}
            </Alan>

            <Alan
              etiket="Fiyat beklentiniz (₺)"
              ad="fiyatBeklentisi"
              hata={durum.hatalar?.fiyatBeklentisi}
            >
              {(ozellikler) => <input type="text" inputMode="numeric" {...ozellikler} />}
            </Alan>
          </div>

          <Alan etiket="İlan başlığı" ad="baslik" hata={durum.hatalar?.baslik}>
            {(ozellikler) => (
              <input type="text" placeholder="Örn: Muhittin'de geniş 3+1" {...ozellikler} />
            )}
          </Alan>

          <div className="grid gap-5 sm:grid-cols-2">
            <Alan etiket="Brüt m²" ad="brutM2" hata={durum.hatalar?.brutM2}>
              {(ozellikler) => (
                <input
                  type="text"
                  inputMode="numeric"
                  defaultValue={baslangic.brutM2}
                  {...ozellikler}
                />
              )}
            </Alan>
            <Alan etiket="Net m²" ad="netM2" hata={durum.hatalar?.netM2}>
              {(ozellikler) => <input type="text" inputMode="numeric" {...ozellikler} />}
            </Alan>
          </div>

          <div className="grid gap-5 sm:grid-cols-3">
            <Alan etiket="Oda sayısı" ad="odaSayisi" hata={durum.hatalar?.odaSayisi}>
              {(ozellikler) => (
                <select defaultValue="" {...ozellikler}>
                  <option value="">—</option>
                  {ODA_SAYILARI.map((secenek) => (
                    <option key={secenek.value} value={secenek.value}>
                      {secenek.label}
                    </option>
                  ))}
                </select>
              )}
            </Alan>
            <Alan etiket="Bulunduğu kat" ad="bulunduguKat" hata={durum.hatalar?.bulunduguKat}>
              {(ozellikler) => (
                <input type="text" defaultValue={baslangic.bulunduguKat} {...ozellikler} />
              )}
            </Alan>
            <Alan etiket="Bina yaşı" ad="binaYasi" hata={durum.hatalar?.binaYasi}>
              {(ozellikler) => (
                <input
                  type="text"
                  inputMode="numeric"
                  defaultValue={baslangic.binaYasi}
                  {...ozellikler}
                />
              )}
            </Alan>
          </div>

          <Alan
            etiket="Açık adres"
            ad="acikAdres"
            hata={durum.hatalar?.acikAdres}
            ipucu="⚠️ Adres YAYINLANMAZ ve ilan sayfasında hiç görünmez; yalnızca görüşmeye hazırlık için."
          >
            {(ozellikler) => <textarea rows={2} {...ozellikler} />}
          </Alan>

          <Alan etiket="Eklemek istedikleriniz" ad="aciklama" hata={durum.hatalar?.aciklama}>
            {(ozellikler) => (
              <textarea
                rows={4}
                placeholder="Isıtma, site içinde mi, eşyalı mı, yenilenen yerler…"
                {...ozellikler}
              />
            )}
          </Alan>
        </div>
      </details>

      {/* Bal küpü — göz görmez, ekran okuyucu atlar, bot doldurur. */}
      <div className="yalnizca-okuyucu" aria-hidden>
        <label htmlFor="websitesi">Web siteniz (bu alanı boş bırakın)</label>
        <input id="websitesi" name="websitesi" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <label className="flex cursor-pointer items-start gap-2.5">
        <input
          type="checkbox"
          name="kvkkOnay"
          className="accent-vurgu mt-1 size-4 shrink-0"
          aria-describedby={durum.hatalar?.kvkkOnay ? 'kvkk-hata' : undefined}
        />
        <span className="text-govde-kucuk">
          <Link href="/kvkk" className="text-vurgu underline underline-offset-2">
            Aydınlatma metnini
          </Link>{' '}
          okudum; başvurumun değerlendirilmesi ve benimle iletişime geçilmesi için kişisel
          verilerimin işlenmesini kabul ediyorum.
          {durum.hatalar?.kvkkOnay ? (
            <span id="kvkk-hata" className="text-hata mt-1 block text-mikro">
              {durum.hatalar.kvkkOnay}
            </span>
          ) : null}
        </span>
      </label>

      {/*
        ⚠️ PAZARLAMA ONAYI AYRI VE ÖNCEDEN İŞARETLİ DEĞİL. İki farklı
        amaçlı işlemeyi tek kutuya sıkıştırmak, onayın "açık rıza"
        niteliğini ortadan kaldırır.
      */}
      <label className="flex cursor-pointer items-start gap-2.5">
        <input
          type="checkbox"
          name="pazarlamaOnayi"
          className="accent-vurgu mt-1 size-4 shrink-0"
        />
        <span className="text-govde-kucuk">
          Çorlu gayrimenkul piyasasıyla ilgili bilgilendirme almak istiyorum.
          <span className="text-metin-3 block text-mikro">
            İsteğe bağlı. Başvurunuzun değerlendirilmesini etkilemez.
          </span>
        </span>
      </label>

      {turnstileSiteAnahtari !== '' ? (
        <>
          <Script
            src="https://challenges.cloudflare.com/turnstile/v0/api.js"
            strategy="lazyOnload"
          />
          <div className="cf-turnstile" data-sitekey={turnstileSiteAnahtari} data-language="tr" />
        </>
      ) : null}

      <GonderButonu />
    </form>
  )
}

function GonderButonu() {
  const { pending } = useFormStatus()

  return (
    <Buton
      type="submit"
      gorunum="koyu"
      boyut="buyuk"
      pasif={pending}
      pasifSebebi={pending ? 'Başvurunuz gönderiliyor, sayfayı kapatmayın.' : undefined}
      tamGenislik
    >
      {pending ? 'Gönderiliyor…' : 'Görüşme talebi gönder'}
    </Buton>
  )
}

/**
 * Onay ekranı — ve fotoğraf yükleme burada.
 *
 * ⚠️ BAŞVURU ARTIK KAYITLI. Bu ekrandaki her şey bir EK: fotoğraf
 * yüklenmese de, sayfa kapatılsa da mülk sahibine ulaşılabilir. Metin de
 * bunu söylüyor — "yüklemezseniz bir şey kaybetmezsiniz".
 */
function OnayEkrani({
  durum,
  fotografEylemi,
  yetkiBelgesiNo,
  yanitSuresi,
  whatsappAdresi,
}: {
  durum: BasvuruDurumu
  fotografEylemi: (form: FormData) => Promise<FotografSonucu>
  yetkiBelgesiNo: string
  yanitSuresi: string
  whatsappAdresi: string | null
}) {
  return (
    <div className="flex flex-col gap-5">
      <div className="bg-basari-zemin rounded-kart flex flex-col gap-2 p-6">
        <p className="text-basari inline-flex items-center gap-2 font-medium">
          <DogrulanmisIkon width={18} height={18} />
          Başvurunuz alındı
        </p>
        <p className="text-metin-2 text-govde-kucuk olcu">
          Ekibimiz bilgileri inceleyip sizinle iletişime geçecek.
          {/*
            ⚠️ SÜRE VAADİ PANELDEN GELİYOR VE BOŞSA HİÇ YAZILMIYOR.
            "Genellikle 1 iş günü içinde" cümlesini Aslıhan adına biz
            yazarsak, tutulup tutulamayacağını bilmediğimiz bir söz
            vermiş oluruz.
          */}
          {yanitSuresi !== '' ? <> {yanitSuresi} dönüş yapıyoruz.</> : null}
        </p>
        {durum.basvuruNo !== undefined ? (
          <p className="text-metin-3 text-mikro">
            Başvuru numaranız: <span className="rakam">#{durum.basvuruNo}</span> — bizi ararsanız bu
            numarayı söylemeniz işimizi kolaylaştırır.
          </p>
        ) : null}
        {yetkiBelgesiNo !== '' ? (
          <p className="text-metin-3 text-mikro">
            Taşınmaz Ticareti Yetki Belgesi No: <span className="rakam">{yetkiBelgesiNo}</span>
          </p>
        ) : null}
      </div>

      {durum.yuklemeIzni !== undefined ? (
        <FotografYukleme
          izin={durum.yuklemeIzni}
          eylem={fotografEylemi}
          whatsappAdresi={whatsappAdresi}
        />
      ) : whatsappAdresi !== null ? (
        <p className="text-metin-2 text-govde-kucuk olcu">
          Fotoğraflarınızı{' '}
          <a href={whatsappAdresi} className="text-vurgu underline underline-offset-2">
            WhatsApp
          </a>{' '}
          üzerinden gönderebilirsiniz.
        </p>
      ) : null}

      <div>
        <Buton href="/" gorunum="ikincil">
          Ana sayfaya dön
        </Buton>
      </div>
    </div>
  )
}

/**
 * Fotoğraf yükleme — onay ekranında, tek tek.
 *
 * ⚠️ DOSYALAR SIRAYLA GİDİYOR, HEPSİ BİRDEN DEĞİL. On dosyayı paralel
 * göndermek 3,3 GB RAM'li sunucuda on eşzamanlı yeniden kodlama demekti
 * (her biri görseli belleğe açıyor). Sıra, ilerlemeyi de dürüst
 * gösteriyor.
 */
function FotografYukleme({
  izin,
  eylem,
  whatsappAdresi,
}: {
  izin: string
  eylem: (form: FormData) => Promise<FotografSonucu>
  whatsappAdresi: string | null
}) {
  const [ilerleme, setIlerleme] = useState<{ biten: number; toplam: number } | null>(null)
  const [biten, setBiten] = useState(0)
  const [hatalar, setHatalar] = useState<string[]>([])
  const girdiId = useId()

  async function dosyalariYukle(dosyalar: FileList | null): Promise<void> {
    const liste = dosyalar === null ? [] : [...dosyalar].slice(0, AZAMI_FOTOGRAF)
    if (liste.length === 0) return

    setHatalar([])
    setIlerleme({ biten: 0, toplam: liste.length })
    let basarili = 0
    const yeniHatalar: string[] = []

    for (const [sira, dosya] of liste.entries()) {
      if (dosya.size > AZAMI_DOSYA_BAYT) {
        yeniHatalar.push(
          `${dosya.name}: çok büyük (${Math.round(dosya.size / 1_000_000)} MB, en fazla 8 MB).`,
        )
        setIlerleme({ biten: sira + 1, toplam: liste.length })
        continue
      }

      const form = new FormData()
      form.set('izin', izin)
      form.set('dosya', dosya)
      const cevap = await eylem(form)
      if (cevap.basarili) basarili += 1
      else yeniHatalar.push(`${dosya.name}: ${cevap.hata ?? 'yüklenemedi.'}`)
      setIlerleme({ biten: sira + 1, toplam: liste.length })
    }

    setBiten((onceki) => onceki + basarili)
    setHatalar(yeniHatalar)
    setIlerleme(null)
  }

  return (
    <div className="rounded-kart border-kenar flex flex-col gap-3 border-[0.5px] p-5">
      <p className="text-govde-kucuk font-medium">Fotoğraf eklemek ister misiniz?</p>
      <p className="text-metin-2 text-mikro olcu">
        İsteğe bağlı ve <strong>başvurunuz zaten kaydedildi</strong> — yüklemezseniz bir şey
        kaybetmezsiniz. En fazla {AZAMI_FOTOGRAF} fotoğraf, dosya başına 8 MB.
      </p>
      {/*
        ⚠️ KONUM BİLGİSİ UYARISI — DÜRÜSTLÜK VE GÜVEN.
        Telefon fotoğrafları GPS taşıyor ve biz onu siliyoruz. Bunu
        söylemek, mülk sahibinin "adresim sızar mı?" sorusunu o soru
        akla gelmeden cevaplıyor.
      */}
      <p className="text-metin-3 text-mikro olcu">
        Fotoğraflardaki konum bilgisi (GPS) yükleme anında siliniyor ve fotoğraflar siz onaylamadan
        hiçbir yerde yayınlanmıyor.
      </p>

      <label htmlFor={girdiId} className="text-govde-kucuk font-medium">
        Fotoğraf seç
      </label>
      <input
        id={girdiId}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        multiple
        disabled={ilerleme !== null}
        onChange={(olay) => void dosyalariYukle(olay.target.files)}
        className="text-govde-kucuk"
      />

      {ilerleme !== null ? (
        <p className="text-metin-2 text-mikro" role="status" aria-live="polite">
          {ilerleme.biten}/{ilerleme.toplam} fotoğraf gönderildi…
        </p>
      ) : null}

      {biten > 0 ? (
        <p className="text-basari text-mikro inline-flex items-center gap-1.5">
          <DogrulanmisIkon width={14} height={14} />
          {biten} fotoğraf alındı.
        </p>
      ) : null}

      {hatalar.length > 0 ? (
        <ul className="text-hata text-mikro flex flex-col gap-1" role="alert">
          {hatalar.map((hata) => (
            <li key={hata}>{hata}</li>
          ))}
        </ul>
      ) : null}

      {whatsappAdresi !== null ? (
        <p className="text-metin-3 text-mikro">
          Yükleme sorun çıkarırsa fotoğrafları{' '}
          <a href={whatsappAdresi} className="text-vurgu underline underline-offset-2">
            WhatsApp
          </a>{' '}
          üzerinden de gönderebilirsiniz.
        </p>
      ) : null}
    </div>
  )
}

/** Etiket + giriş + hata üçlüsü; `aria-describedby` bağını kurar. */
function Alan({
  etiket,
  ad,
  hata,
  ipucu,
  zorunlu = false,
  children,
}: {
  etiket: string
  ad: string
  hata?: string
  ipucu?: string
  zorunlu?: boolean
  children: (ozellikler: {
    id: string
    name: string
    className: string
    'aria-describedby'?: string
    'aria-invalid'?: true
  }) => React.ReactNode
}) {
  const id = useId()
  const hataId = `${id}-hata`
  const ipucuId = `${id}-ipucu`
  const aciklamalar = [hata ? hataId : null, ipucu ? ipucuId : null].filter(Boolean).join(' ')

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-govde-kucuk font-medium">
        {etiket}
        {zorunlu ? (
          <span className="text-metin-3 font-normal"> (zorunlu)</span>
        ) : (
          <span className="text-metin-3 font-normal"> (isteğe bağlı)</span>
        )}
      </label>

      {children({
        id,
        name: ad,
        className: sinif(
          'rounded-buton bg-yuzey text-govde min-h-11 w-full border-[0.5px] px-3 py-2',
          'transition-colors duration-[150ms]',
          hata ? 'border-hata' : 'border-kenar-giris',
        ),
        ...(aciklamalar !== '' ? { 'aria-describedby': aciklamalar } : {}),
        ...(hata ? { 'aria-invalid': true as const } : {}),
      })}

      {ipucu ? (
        <p id={ipucuId} className="text-metin-3 text-mikro olcu">
          {ipucu}
        </p>
      ) : null}

      {hata ? (
        <p id={hataId} className="text-hata text-mikro">
          {hata}
        </p>
      ) : null}
    </div>
  )
}
