'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

import { SayiAlani, sayiyaCevir } from '@/components/hesaplayici/Alanlar'
import { gozlemOlayi } from '@/lib/olcum/istemci'
import { Buton } from '@/components/ui/Buton'
import { Feragat } from '@/components/ui/Feragat'
import { BilgiIkon, OkIkon, WhatsappIkon } from '@/components/ui/Ikon'
import { Rozet } from '@/components/ui/Rozet'
import { paraYaz, sayiYaz } from '@/lib/bicimlendirme'
import {
  BINA_DURUMLARI,
  degerlemeYap,
  GUVEN_ETIKETLERI,
  KAT_TIPLERI,
  type BinaDurumu,
  type DegerlemeKatsayilari,
  type KatTipi,
} from '@/lib/degerleme/motor'
import { raporAdresi } from '@/lib/rapor/parametreler'
import { sinif } from '@/lib/sinif'

/**
 * "Evim ne eder?" sihirbazı.
 *
 * ⚠️ Sonuç iletişim bilgisi arkasında KİLİTLİ DEĞİL (CLAUDE.md kural 6b).
 * Ziyaretçi hiçbir şey vermeden gerçek bir sonuç görür. İletişim yalnızca
 * *derinleştirme* için istenir: gerçek değerleme randevusu.
 *
 * Akış tek ekranda ve canlı: kullanıcı m² girdiği anda aralık belirmeye
 * başlar, diğer alanlarla daralır. Adım adım ilerleyen bir sihirbaz burada
 * daha kötü olurdu — sonucun her girdiyle nasıl değiştiğini görmek, aracın
 * kendisini öğretiyor.
 */

export interface MahalleSecenegi {
  slug: string
  ad: string
  m2Fiyati: number | null
  gozlemSayisi: number | null
}

export function DegerlemeSihirbazi({
  mahalleler,
  katsayilar,
  whatsapp,
}: {
  mahalleler: MahalleSecenegi[]
  katsayilar: DegerlemeKatsayilari
  whatsapp: string | null
}) {
  const [mahalleSlug, setMahalleSlug] = useState('')
  const [m2, setM2] = useState('')
  const [kat, setKat] = useState<KatTipi | ''>('')
  const [binaYasi, setBinaYasi] = useState('')
  const [durum, setDurum] = useState<BinaDurumu | ''>('')

  const secilenMahalle = mahalleler.find((mahalle) => mahalle.slug === mahalleSlug) ?? null

  /**
   * ⚠️ ÖLÇÜM, ARACIN DAVRANIŞINI DEĞİŞTİRMİYOR.
   *
   * `gozlemOlayi` onay yoksa hiçbir şey yapmıyor (fonksiyon var olmuyor) ve
   * hiçbir dalda hesaplamaya girmiyor. Aracın çıktısı ölçüm açık ya da
   * kapalıyken birebir aynı — panelde görünmek için sonucu değiştiren bir
   * ölçüm, ölçüm değil müdahaledir.
   *
   * ⚠️ Neden alan alan: bu form çok adımlı bir sihirbaz değil, canlı
   * hesaplayan tek sayfa. "Hangi adımda bırakıldı" sorusunun buradaki
   * karşılığı "hangi alana kadar dolduruldu" — gerekçe
   * `lib/gozlem/tipler.ts` içinde.
   */
  const doldurulanlar = useRef<Set<string>>(new Set())
  const sonAlan = useRef<string | null>(null)
  const tamamlandi = useRef(false)

  /**
   * ⚠️ Alan listesi etkinin İÇİNDE kuruluyor.
   *
   * Dışarıda kurulsaydı her render'da yeni bir dizi olur ve bağımlılık
   * listesine girmesi gerekirdi — bu da etkiyi her render'da koşturur.
   * Bağımlılıkları tek tek yazıp diziyi dışarıda bırakmak ise lint
   * uyarısı üretiyordu; ikisinin de doğru cevabı diziyi içeri almak.
   */
  useEffect(() => {
    const alanlar: readonly [string, string][] = [
      ['mahalle', mahalleSlug],
      ['m2', m2],
      ['kat', kat],
      ['binaYasi', binaYasi],
      ['durum', durum],
    ]

    for (const [anahtar, deger] of alanlar) {
      if (deger === '' || doldurulanlar.current.has(anahtar)) continue
      doldurulanlar.current.add(anahtar)
      sonAlan.current = anahtar
      gozlemOlayi('degerleme_alani', anahtar)
    }
  }, [mahalleSlug, m2, kat, binaYasi, durum])

  const sonuc = useMemo(
    () =>
      degerlemeYap(
        {
          mahalleM2Fiyati: secilenMahalle?.m2Fiyati ?? null,
          gozlemSayisi: secilenMahalle?.gozlemSayisi ?? null,
          brutM2: sayiyaCevir(m2),
          kat: kat || null,
          binaYasi: sayiyaCevir(binaYasi),
          durum: durum || null,
        },
        katsayilar,
      ),
    [secilenMahalle, m2, kat, binaYasi, durum, katsayilar],
  )

  useEffect(() => {
    if (sonuc.durum === 'hesaplandi' && !tamamlandi.current) {
      tamamlandi.current = true
      gozlemOlayi('degerleme_tamamlandi')
    }
  }, [sonuc.durum])

  /**
   * ⚠️ "Bırakıldı" olayı sayfa kapanırken gönderiliyor, alan değişiminde
   * değil: aksi hâlde her tuş vuruşu bir "bırakma" sayılırdı. Sonuç
   * görüldüyse hiç gönderilmiyor — o artık bir tamamlama.
   */
  useEffect(() => {
    const kapanis = () => {
      if (tamamlandi.current) return
      if (sonAlan.current === null) return
      gozlemOlayi('degerleme_birakildi', sonAlan.current)
    }
    window.addEventListener('pagehide', kapanis)
    return () => window.removeEventListener('pagehide', kapanis)
  }, [])

  return (
    <div className="grid gap-8 lg:grid-cols-[24rem_minmax(0,1fr)] lg:gap-12">
      <form className="flex flex-col gap-5" onSubmit={(olay) => olay.preventDefault()}>
        <Secim
          etiket="Mahalle"
          deger={mahalleSlug}
          onDegisim={setMahalleSlug}
          bosEtiket="Mahalle seçin"
          secenekler={mahalleler.map((mahalle) => ({
            value: mahalle.slug,
            label: mahalle.ad,
            // Verisi olmayan mahalle seçilebilir ama bunu önceden söylüyoruz.
            devreDisi: mahalle.m2Fiyati === null,
          }))}
        />

        <SayiAlani
          etiket="Brüt metrekare"
          deger={m2}
          onDegisim={setM2}
          birim="m²"
          yerTutucu="135"
          ipucu="Tapuda veya ilanda yazan brüt alan"
        />

        <Secim
          etiket="Bulunduğu kat"
          deger={kat}
          onDegisim={(deger) => setKat(deger as KatTipi | '')}
          bosEtiket="Belirtmek istemiyorum"
          secenekler={KAT_TIPLERI.map((tip) => ({ value: tip.value, label: tip.label }))}
        />

        <SayiAlani
          etiket="Bina yaşı"
          deger={binaYasi}
          onDegisim={setBinaYasi}
          birim="yaş"
          bicimli={false}
          yerTutucu="7"
        />

        <Secim
          etiket="Yapının durumu"
          deger={durum}
          onDegisim={(deger) => setDurum(deger as BinaDurumu | '')}
          bosEtiket="Belirtmek istemiyorum"
          secenekler={BINA_DURUMLARI.map((tip) => ({ value: tip.value, label: tip.label }))}
        />
      </form>

      <div>
        {sonuc.durum === 'hesaplandi' ? (
          <SonucEkrani
            sonuc={sonuc.veri}
            mahalle={secilenMahalle}
            whatsapp={whatsapp}
            /**
             * ⚠️ KÖPRÜ ADRESİ SONUÇ DEĞİL GİRDİ TAŞIYOR — rapor
             * adresindeki kuralın aynısı (CLAUDE.md "Raporlar"). Tahmini
             * değeri adres çubuğuna yazmak, düzenlenebilir bir sayıyı
             * başvuru formuna sokmak olurdu.
             */
            basvuruBaglantisi={raporAdresi('/portfoye-ekle', {
              mahalle: mahalleSlug,
              m2: sayiyaCevir(m2),
              kat: kat || null,
              yas: sayiyaCevir(binaYasi),
            })}
            raporBaglantisi={raporAdresi('/rapor/degerleme', {
              mahalle: mahalleSlug,
              m2: sayiyaCevir(m2),
              kat: kat || null,
              yas: sayiyaCevir(binaYasi),
              durum: durum || null,
            })}
          />
        ) : (
          <BeklemeEkrani
            sebep={sonuc.sebep}
            mahalleAdi={secilenMahalle?.ad ?? null}
            mahalleSecildi={secilenMahalle !== null}
          />
        )}
      </div>
    </div>
  )
}

function SonucEkrani({
  sonuc,
  mahalle,
  whatsapp,
  raporBaglantisi,
  basvuruBaglantisi,
}: {
  sonuc: Extract<ReturnType<typeof degerlemeYap>, { durum: 'hesaplandi' }>['veri']
  mahalle: MahalleSecenegi | null
  whatsapp: string | null
  raporBaglantisi: string
  basvuruBaglantisi: string
}) {
  const guvenTonlari = {
    yuksek: 'basari',
    orta: 'uyari',
    dusuk: 'hata',
  } as const

  return (
    <div className="flex flex-col gap-5">
      {/*
        ⚠️ SONUÇ KARTI ALTIN ÇERÇEVE ALIYOR — sayfanın cevabı burası.

        Şartname altına üç yer ayırıyor: bölüm ayraçları, yatırım kartının
        çerçevesi ve kira çarpanı satırının üst çizgisi. Değerleme sonucu
        ikincisiyle aynı rol: sayfanın taşıdığı tek rakam.

        ⚠️ Çerçeve DEKORATİF: sonucun kendisi metinle de anlatılıyor, renk
        tek başına bilgi taşımıyor (WCAG 1.4.1).
      */}
      <div className="border-gold-cizgi bg-yuzey shadow-kart rounded-buyuk border p-6 sm:p-8">
        <p className="text-metin-3 text-mikro font-medium">Tahmini değer aralığı</p>

        <p className="rakam text-rakam mt-2 font-medium sm:text-rakam-buyuk">
          {paraYaz(sonuc.altDeger)}
          <span className="text-metin-3 mx-2 font-normal">–</span>
          {paraYaz(sonuc.ustDeger)}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Rozet ton={guvenTonlari[sonuc.guvenDuzeyi]}>
            Güven düzeyi: {GUVEN_ETIKETLERI[sonuc.guvenDuzeyi]}
          </Rozet>
          {sonuc.gozlemSayisi !== null ? (
            <Rozet>
              {mahalle?.ad} — {sayiYaz(sonuc.gozlemSayisi)} gözlem
            </Rozet>
          ) : null}
        </div>

        {sonuc.guvenDuzeyi === 'dusuk' ? (
          <p className="text-metin-2 border-kenar mt-4 border-t-[0.5px] pt-4 text-govde-kucuk leading-relaxed">
            <strong className="font-medium">Bu aralık neden geniş?</strong> Bu mahalle için
            elimizdeki gözlem sayısı henüz az veya bazı özellikler hesaba katılamadı. Dar bir aralık
            verip yanılmaktansa geniş ve dürüst bir aralık vermeyi tercih ediyoruz.
          </p>
        ) : null}
      </div>

      {/* Yöntem — kara kutu olmasın */}
      <details className="border-kenar bg-yuzey rounded-kart group border-[0.5px] p-5">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-govde-kucuk font-medium marker:content-none">
          <BilgiIkon width={16} height={16} className="text-metin-3" />
          Bu tahmin nasıl hesaplandı?
          <span className="text-metin-3 ml-auto transition-transform group-open:rotate-45">+</span>
        </summary>

        <dl className="mt-4 flex flex-col gap-2 text-govde-kucuk">
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-metin-2">{mahalle?.ad} mahallesi ortalama m² fiyatı</dt>
            <dd className="rakam font-medium">{paraYaz(mahalle?.m2Fiyati ?? null)}</dd>
          </div>

          {sonuc.etkiler.map((etki) => (
            <div key={etki.ad} className="flex items-baseline justify-between gap-4">
              <dt className="text-metin-2">
                {etki.ad}
                <span className="text-metin-3"> — {etki.aciklama}</span>
              </dt>
              <dd className="rakam font-medium">× {etki.katsayi.toLocaleString('tr-TR')}</dd>
            </div>
          ))}

          <div className="border-kenar flex items-baseline justify-between gap-4 border-t-[0.5px] pt-2">
            <dt className="font-medium">Tahmini m² birim fiyatı</dt>
            <dd className="rakam font-medium">{paraYaz(sonuc.m2BirimFiyati)}</dd>
          </div>
        </dl>

        {sonuc.katilmayanFaktorler.length > 0 ? (
          <p className="text-metin-3 mt-4 text-mikro leading-relaxed">
            <strong className="font-medium">Hesaba katılmayanlar:</strong>{' '}
            {sonuc.katilmayanFaktorler.join(', ')}. Bu faktörlerin katsayıları henüz tanımlanmadığı
            için tahmine dahil edilmedi — varsayım üretmiyoruz.
          </p>
        ) : null}
      </details>

      {/* Kademeli bağlılık: sonuç zaten görüldü, şimdi derinleşme teklifi */}
      <div className="border-vurgu/20 bg-vurgu-zemin rounded-kart border-[0.5px] p-5 sm:p-6">
        <h2 className="font-sans text-govde font-medium">
          Bu bir tahmin. Gerçek değerleme daha fazlasını gerektirir.
        </h2>
        <p className="text-metin-2 mt-2 text-govde-kucuk leading-relaxed">
          Yukarıdaki aralık mahalle ortalamalarına dayanıyor. Gerçek değeri; cephe, manzara, bina
          yönetimi, kat planı, aidat ve o an piyasada kaç benzeri olduğu belirler. Taşınmazı yerinde
          görüp size gerçek bir fiyat aralığı ve satış stratejisi sunabiliriz.
        </p>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          {/* ⚠️ Rapor iletişim bilgisinin ARKASINDA DEĞİL (CLAUDE.md 6b):
              ziyaretçi hiçbir şey vermeden raporu açıp PDF olarak kaydedebilir.
              İletişim yalnızca YERİNDE değerleme için isteniyor. */}
          <Buton href={raporBaglantisi} gorunum="ikincil">
            Ayrıntılı raporu aç
          </Buton>
          <Buton href={`/iletisim?tip=degerleme${mahalle ? `&mahalle=${mahalle.slug}` : ''}`}>
            Gerçek değerleme isteyin
            <OkIkon width={16} height={16} />
          </Buton>
          {/*
            ⚠️ İKİ AKIŞ AYRI, AMA KÖPRÜ VAR — ve köprü VERİ TAŞIYOR.
            Buraya kadar gelen ziyaretçi mahalleyi, m²'yi, katı ve bina
            yaşını zaten yazdı. Köprü bu değerleri taşımasaydı hepsini
            ikinci kez yazması gerekir ve tam da karar verdiği noktada
            düşerdi.
          */}
          <Buton href={basvuruBaglantisi} gorunum="ikincil">
            Bu mülkü portföye sunun
          </Buton>
          {whatsapp ? (
            <Buton href={whatsapp} dis gorunum="ikincil">
              <WhatsappIkon width={16} height={16} />
              WhatsApp&apos;tan sorun
            </Buton>
          ) : null}
        </div>
      </div>

      <Feragat ek="Bu tahmin bilgilendirme amaçlıdır; SPK lisanslı gayrimenkul değerleme raporu yerine geçmez." />
    </div>
  )
}

function BeklemeEkrani({
  sebep,
  mahalleAdi,
  mahalleSecildi,
}: {
  sebep: 'mahalle_verisi_yok' | 'm2_girilmedi'
  mahalleAdi: string | null
  mahalleSecildi: boolean
}) {
  // Mahalle seçilmiş ama o mahallenin verisi yoksa, bu bir "eksik girdi"
  // değil "elimizde veri yok" durumudur ve öyle söylenmelidir.
  if (sebep === 'mahalle_verisi_yok' && mahalleSecildi) {
    return (
      <div className="border-kenar bg-uyari-zemin rounded-kart border-[0.5px] p-6">
        <h2 className="font-sans text-govde font-medium">
          {mahalleAdi} için henüz yeterli veri yok
        </h2>
        <p className="text-metin-2 mt-2 text-govde-kucuk leading-relaxed">
          Bu mahalle için güvenilir bir ortalama üretecek kadar gözlem toplamadık. Tahmini bir rakam
          göstermek yerine size doğrudan yardımcı olmayı tercih ediyoruz — mahalleyi biliyoruz,
          taşınmazınızı konuşalım.
        </p>
        <div className="mt-4">
          <Buton href="/iletisim?tip=degerleme">Bize sorun</Buton>
        </div>
      </div>
    )
  }

  return (
    <div className="border-kenar bg-yuzey-2/60 rounded-kart flex flex-col items-center gap-3 border-[0.5px] border-dashed px-6 py-16 text-center">
      <p className="font-medium">
        {mahalleSecildi ? 'Metrekareyi girin' : 'Mahalleyi seçin, sonuç anında belirsin'}
      </p>
      <p className="text-metin-2 max-w-sm text-govde-kucuk leading-relaxed">
        Hiçbir iletişim bilgisi istemiyoruz. Sonucu göreceksiniz; devamını isteyip istememek size
        kalmış.
      </p>
    </div>
  )
}

function Secim({
  etiket,
  deger,
  onDegisim,
  secenekler,
  bosEtiket,
}: {
  etiket: string
  deger: string
  onDegisim: (yeni: string) => void
  secenekler: { value: string; label: string; devreDisi?: boolean }[]
  bosEtiket: string
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-govde-kucuk font-medium">
        {etiket}
        <select
          value={deger}
          onChange={(olay) => onDegisim(olay.target.value)}
          className={sinif(
            'border-kenar-giris bg-yuzey rounded-buton focus:border-vurgu mt-1.5 min-h-11 w-full border-[0.5px] px-3 text-govde font-normal',
          )}
        >
          <option value="">{bosEtiket}</option>
          {secenekler.map((secenek) => (
            <option key={secenek.value} value={secenek.value}>
              {secenek.label}
              {secenek.devreDisi ? ' (veri yok)' : ''}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}
