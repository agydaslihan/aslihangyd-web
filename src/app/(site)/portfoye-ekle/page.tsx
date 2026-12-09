import type { Metadata } from 'next'
import Link from 'next/link'

import { PortfoyBasvuruFormu } from '@/components/basvuru/PortfoyBasvuruFormu'
import { SayfaVitrini } from '@/components/duzen/SayfaVitrini'
import { Eyebrow } from '@/components/ui/Bolum'
import { Buton } from '@/components/ui/Buton'
import { DogrulanmisIkon, UyariIkon } from '@/components/ui/Ikon'
import { whatsappBaglantisi } from '@/lib/bicimlendirme'
import { turnstileSiteAnahtari } from '@/lib/guvenlik/turnstile'
import { kurumsalBilgileriGetir, whatsappNumarasi } from '@/lib/kurumsal'
import { mutlakAdres } from '@/lib/site'
import { mahalleleriGetir } from '@/lib/veri/mahalleler'
import { bolumKapisi } from '@/lib/veri/siteBolumleri'

import { basvuruFotografiYukle, portfoyBasvurusuGonder } from './eylemler'

/**
 * Portföy başvurusu — mülk sahibi mülkünü portföye sunuyor.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ `/degerleme` İLE AYNI ŞEY DEĞİL VE SAYFA BUNU AÇIKÇA SÖYLÜYOR.
 *
 *   · `/degerleme`     → "evim ne eder?" · duvarsız · iletişim istemiyor
 *   · `/portfoye-ekle` → "evimi sizinle satmak istiyorum" · iletişim alıyor
 *
 * İki sayfa birbirine köprüyle bağlı: yanlış kapıya gelen ziyaretçi
 * kaybolmasın.
 *
 * ⚠️ BEKLENTİ ÖNDE KURULUYOR. "Bu form bir ilan yayınlamaz" cümlesi
 * sayfanın en üstünde, formdan ÖNCE. Beklenti yanlış kurulursa ilk
 * aramada hayal kırıklığı oluyor ve o konuşma portföyle değil özürle
 * başlıyor.
 *
 * ⚠️ SEO AĞIRLIĞI BAŞLIKTA, SLUG'DA DEĞİL. `/portfoye-ekle` hem satılık
 * hem kiralık akışını taşıyor; `/evimi-satmak-istiyorum` gibi bir slug
 * formun yarısını yanlış tanıtırdı. Arama niyeti `<title>`, H1 ve gövde
 * metninde.
 * ─────────────────────────────────────────────────────────────────────────
 */
export const metadata: Metadata = {
  title: 'Evinizi veya iş yerinizi satmak ya da kiraya vermek mi istiyorsunuz? — Çorlu',
  description:
    'Çorlu’da taşınmazınızı portföyümüze sunun. Görüşme talebinizi alıyor, yetkilendirme ' +
    'sözleşmesini düzenliyor ve ilanı yetki belgeli olarak biz yayınlıyoruz.',
  alternates: { canonical: mutlakAdres('/portfoye-ekle') },
}

/** Videodaki üç adım — beklentiyi dürüstçe kuran kısım. */
const ADIMLAR = [
  {
    baslik: 'Görüşme talebi gönderin',
    metin:
      'Aşağıdaki formu doldurun. Üç alan zorunlu; gerisini isterseniz boş bırakın, ' +
      'görüşmede konuşuruz.',
  },
  {
    baslik: 'Yetkilendirme sözleşmesini düzenleyelim',
    metin:
      'Taşınmazı birlikte değerlendirip fiyat ve pazarlama planında anlaşırız; ' +
      'yetkilendirme sözleşmesini yazılı olarak düzenleriz.',
  },
  {
    baslik: 'Gerektiğinde EİDS ilan izni verin',
    metin:
      'Satılık taşınmaz ilanları için mülk sahibinin e-Devlet üzerinden ilan yetkisi ' +
      'vermesi yasal zorunluluk. İlanı ancak bu izinle yayınlayabiliriz.',
  },
]

/**
 * Köprüden gelen değerler.
 *
 * ⚠️ HEPSİ GİRDİ, HİÇBİRİ SONUÇ. Değerleme aracından gelen adres
 * tahmini değeri taşımıyor — taşısaydı adres çubuğu düzenlenerek
 * başvuruya uydurma bir "değerleme" yazılabilirdi (rapor adreslerindeki
 * kuralın aynısı).
 *
 * ⚠️ Doğrulama YİNE SUNUCUDA: bu değerler yalnızca kutulara ÖN DEĞER
 * olarak yazılıyor; gönderimde Zod'dan ve koleksiyon kancasından
 * geçiyorlar. Adres çubuğundan gelen bir sayı, elle yazılmış bir sayıdan
 * daha güvenilir değil.
 */
export default async function PortfoyeEkleSayfasi({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  // ⚠️ Bölüm kapısı EN BAŞTA: kapalıysa hiçbir veri sorgusu çalışmasın.
  await bolumKapisi('portfoye_ekle')

  const [mahalleler, kurumsal, parametreler] = await Promise.all([
    mahalleleriGetir().catch(() => []),
    kurumsalBilgileriGetir(),
    searchParams,
  ])

  const tek = (ad: string): string => {
    const deger = parametreler[ad]
    return typeof deger === 'string' ? deger.slice(0, 40) : ''
  }

  const baslangic = {
    // ⚠️ Mahalle yalnızca GERÇEKTEN VAR OLAN bir slug ise kabul ediliyor;
    // uydurma bir slug seçili görünen ama hiçbir mahalleye karşılık
    // gelmeyen bir kutu üretirdi.
    mahalle: mahalleler.some((mahalle) => mahalle.slug === tek('mahalle')) ? tek('mahalle') : '',
    brutM2: tek('m2'),
    bulunduguKat: tek('kat'),
    binaYasi: tek('yas'),
  }

  const yetkiBelgesiNo =
    typeof kurumsal?.yetkiBelgesiNo === 'string' ? kurumsal.yetkiBelgesiNo.trim() : ''
  const yanitSuresi =
    typeof kurumsal?.basvuruYanitSuresi === 'string' ? kurumsal.basvuruYanitSuresi.trim() : ''

  const whatsapp = whatsappBaglantisi(
    whatsappNumarasi(kurumsal),
    'Merhaba, taşınmazımı portföyünüze sunmak istiyorum.',
  )

  return (
    <>
      {/*
        ⚠️ ORTAK AÇILIŞ BANDI — `sayfaAcilisi.test.ts` bunu denetliyor.
        Sayfadan sayfaya geçen ziyaretçinin iki farklı site gezmemesi için
        açılış bandı bütün sayfalarda aynı; muafiyet yalnızca bandın
        yanlış olacağı sayfalarda (tam ekran harita, yazdırma çıktısı).
      */}
      <SayfaVitrini>
        <Eyebrow>Mülk sahipleri için</Eyebrow>
        <h1 className="text-metin mt-4 font-baslik text-baslik-1-mobil font-medium sm:text-baslik-1">
          Taşınmazınızı portföyümüze sunun
        </h1>
        <p className="text-metin-2 mt-5 text-govde leading-relaxed">
          Çorlu ve çevresinde satmak ya da kiraya vermek istediğiniz bir taşınmazınız varsa görüşme
          talebinizi buradan iletebilirsiniz.{' '}
          <strong className="text-metin font-medium">Bu form bir ilan yayınlamaz</strong> —
          başvurunuzu alır, sizinle görüşürüz.
        </p>
      </SayfaVitrini>

      <div className="kapsayici py-12 sm:py-16">
        {/*
        ⚠️ BU UYARI FORMDAN ÖNCE VE GÖRMEZDEN GELİNEMEYECEK BİÇİMDE.
        Şartnamenin açık şartı: beklenti yanlış kurulursa ilk aramada
        hayal kırıklığı oluyor.
      */}
        <div className="rounded-kart bg-uyari-zemin flex items-start gap-3 p-5">
          <UyariIkon width={18} height={18} className="text-uyari mt-0.5 shrink-0" />
          <div className="flex flex-col gap-1.5">
            <p className="text-govde-kucuk font-medium">Bu form bir ilan yayınlamaz.</p>
            <p className="text-metin-2 text-govde-kucuk olcu">
              Başvurunuzu alır, sizinle görüşür, yetkilendirme tamamlanınca ilanı biz yayınlarız.
              Formu doldurmanız taşınmazınızın sitede görünmesi anlamına gelmez.
            </p>
          </div>
        </div>

        {/* ── Üç adım ───────────────────────────────────────────────────── */}
        <section className="mt-10" aria-labelledby="adimlar-basligi">
          <h2 id="adimlar-basligi" className="font-baslik text-baslik-3 font-medium">
            Nasıl işliyor?
          </h2>
          <ol className="mt-5 grid gap-4 lg:grid-cols-3">
            {ADIMLAR.map((adim, sira) => (
              <li
                key={adim.baslik}
                className="rounded-kart border-kenar bg-yuzey flex flex-col gap-2 border-[0.5px] p-5"
              >
                <span className="text-vurgu rakam text-mikro font-medium">
                  {sira + 1}/{ADIMLAR.length}
                </span>
                <h3 className="text-govde font-medium">{adim.baslik}</h3>
                <p className="text-metin-2 text-govde-kucuk olcu">{adim.metin}</p>
              </li>
            ))}
          </ol>

          {yetkiBelgesiNo !== '' ? (
            <p className="text-metin-3 text-mikro mt-4 inline-flex items-center gap-1.5">
              <DogrulanmisIkon width={14} height={14} />
              Taşınmaz Ticareti Yetki Belgesi No: <span className="rakam">{yetkiBelgesiNo}</span>
            </p>
          ) : null}
        </section>

        {/* ── Değerleme köprüsü ─────────────────────────────────────────── */}
        {/*
        ⚠️ KÖPRÜ FORMDAN ÖNCE. Yanlış kapıya gelen ziyaretçi, on dört
        alanlık bir formu görmeden doğru yere gidebilmeli.
      */}
        <aside className="rounded-kart border-kenar mt-10 flex flex-col gap-2 border-[0.5px] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-govde-kucuk font-medium">
              Önce “ne eder?” sorusunun cevabını mı arıyorsunuz?
            </p>
            <p className="text-metin-2 text-mikro olcu">
              Değerleme aracı mahalle verisine dayalı bir aralık veriyor — sonucu görmek için
              iletişim bilgisi istemiyoruz.
            </p>
          </div>
          <Buton href="/degerleme" gorunum="ikincil">
            Değerleme aracına git
          </Buton>
        </aside>

        {/* ── Form ──────────────────────────────────────────────────────── */}
        <section className="olcu-genis mt-10" aria-labelledby="form-basligi">
          <h2 id="form-basligi" className="font-baslik text-baslik-3 font-medium">
            Görüşme talebi
          </h2>
          <p className="text-metin-2 text-govde-kucuk olcu mt-2 mb-6">
            Zorunlu alanlar yalnızca üç tane. Gerisini telefonda konuşuruz.
          </p>

          <PortfoyBasvuruFormu
            eylem={portfoyBasvurusuGonder}
            fotografEylemi={basvuruFotografiYukle}
            mahalleler={mahalleler.map((mahalle) => ({ slug: mahalle.slug, ad: mahalle.ad }))}
            baslangic={baslangic}
            turnstileSiteAnahtari={turnstileSiteAnahtari()}
            yetkiBelgesiNo={yetkiBelgesiNo}
            yanitSuresi={yanitSuresi}
            whatsappAdresi={whatsapp}
          />

          {whatsapp !== null ? (
            <p className="text-metin-3 text-mikro mt-6">
              Form yerine doğrudan yazmayı tercih ederseniz{' '}
              <a href={whatsapp} className="text-vurgu underline underline-offset-2">
                WhatsApp
              </a>{' '}
              da açık.
            </p>
          ) : null}

          <p className="text-metin-3 text-mikro mt-3">
            Kişisel verilerinizin nasıl işlendiğini{' '}
            <Link href="/kvkk" className="text-vurgu underline underline-offset-2">
              aydınlatma metninde
            </Link>{' '}
            bulabilirsiniz.
          </p>
        </section>
      </div>
    </>
  )
}
