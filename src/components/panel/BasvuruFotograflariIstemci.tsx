'use client'

import { useState, useTransition } from 'react'

import { fotografiKutuphaneyeAl, fotografiReddet } from '@/lib/basvuru/panelEylemleri'

import './basvuruPaneli.css'

/**
 * Karantina fotoğraflarının onay arayüzü.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ İKİ KARAR, İKİ DÜĞME — VE "SİL" YOK.
 *
 * "Kütüphaneye al" fotoğrafı `medya` koleksiyonuna kopyalıyor; "Reddet"
 * yalnızca durumunu değiştiriyor. Silme düğmesi bilinçli olarak yok:
 * silme bu projede yalnızca yöneticide ve geri alınamıyor, karantina
 * kaydı ise "bu fotoğraf mülk sahibinden geldi" bilgisinin tek taşıyıcısı.
 * Dosya saklama süresi dolduğunda başvuruyla birlikte gidiyor.
 *
 * ⚠️ KÜTÜPHANEYE ALMAK, İLANA EKLEMEK DEĞİL. Fotoğraf kütüphaneye
 * girdikten sonra ilanın Medya sekmesinden eklenmesi gerekiyor. İki adımı
 * birleştirmek, onaylanan her fotoğrafı otomatik olarak bir ilan
 * sayfasına koymak olurdu — kapak sırası ve görsel bütçesi kararları
 * Aslıhan'ın.
 * ─────────────────────────────────────────────────────────────────────────
 */

export interface KarantinaGorseli {
  id: number
  url: string
  gonderilenAd: string
  islemNotu: string
  durum: string
}

const ROZET: Record<string, { metin: string; sinif: string }> = {
  karantina: { metin: 'Karantinada', sinif: '' },
  kutuphaneye_alindi: { metin: 'Kütüphanede', sinif: 'onayli' },
  reddedildi: { metin: 'Reddedildi', sinif: 'red' },
}

export default function BasvuruFotograflariIstemci({
  gorseller,
}: {
  gorseller: KarantinaGorseli[]
}) {
  const [sonuclar, setSonuclar] = useState<Record<number, string>>({})
  const [calisiyor, gecis] = useTransition()

  if (gorseller.length === 0) {
    return (
      <div className="basvuru-fotograflar">
        <p className="basvuru-bos">
          Bu başvuruda fotoğraf yok. Mülk sahibi yüklememiş ya da WhatsApp&apos;tan göndermiş
          olabilir.
        </p>
      </div>
    )
  }

  const uygula = (id: number, is: () => Promise<{ basarili: boolean; mesaj?: string }>) =>
    gecis(async () => {
      const cevap = await is()
      setSonuclar((onceki) => ({
        ...onceki,
        [id]: cevap.mesaj ?? (cevap.basarili ? 'Tamamlandı.' : 'İşlem tamamlanamadı.'),
      }))
    })

  return (
    <div className="basvuru-fotograflar">
      <p className="basvuru-uyari">
        ⚠️ Bu fotoğraflar <strong>karantinada</strong>: siteye çıkmıyor ve oturumsuz hiç kimse
        göremiyor. Konum bilgisi (EXIF/GPS) yükleme anında silindi — hangi dosyada veri bulunduğu
        her kartın altında yazıyor.
      </p>

      <ul className="basvuru-izgara">
        {gorseller.map((gorsel) => {
          const rozet = ROZET[gorsel.durum] ?? ROZET.karantina
          const karantinada = gorsel.durum === 'karantina'

          return (
            <li key={gorsel.id} className="basvuru-kart">
              {/* eslint-disable-next-line @next/next/no-img-element -- Payload dosya ucu, next/image panelde kullanılmıyor. */}
              <img src={gorsel.url} alt="" width={240} height={180} loading="lazy" />

              <span className={`basvuru-rozet ${rozet?.sinif ?? ''}`}>{rozet?.metin}</span>

              {gorsel.gonderilenAd !== '' ? (
                <span className="basvuru-kart-ad" title={gorsel.gonderilenAd}>
                  {gorsel.gonderilenAd}
                </span>
              ) : null}

              {gorsel.islemNotu !== '' ? (
                <p className="basvuru-kart-not">{gorsel.islemNotu}</p>
              ) : null}

              {karantinada ? (
                <div className="basvuru-dugmeler">
                  <button
                    type="button"
                    className="basvuru-dugme"
                    disabled={calisiyor}
                    onClick={() => uygula(gorsel.id, () => fotografiKutuphaneyeAl(gorsel.id))}
                  >
                    Kütüphaneye al
                  </button>
                  <button
                    type="button"
                    className="basvuru-dugme"
                    disabled={calisiyor}
                    onClick={() => uygula(gorsel.id, () => fotografiReddet(gorsel.id))}
                  >
                    Reddet
                  </button>
                </div>
              ) : null}

              {sonuclar[gorsel.id] !== undefined ? (
                <p className="basvuru-sonuc" role="status">
                  {sonuclar[gorsel.id]}
                </p>
              ) : null}
            </li>
          )
        })}
      </ul>

      <p className="basvuru-kart-not">
        ⚠️ Kütüphaneye almak, fotoğrafı ilana EKLEMEK değil. Onaylanan fotoğraf görsel kütüphanesine
        kopyalanıyor; ilana eklemeyi ilanın Medya sekmesinden siz yapıyorsunuz — kapak sırası ve
        görsel bütçesi kararı sizin.
      </p>
    </div>
  )
}
