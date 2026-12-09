'use client'

import { useState, useTransition } from 'react'

import { basvuruyuIlanaDonustur } from '@/lib/basvuru/panelEylemleri'

import './basvuruPaneli.css'

/**
 * Başvuruyu taslak ilana dönüştüren düğme.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ DÜĞME NE YAPACAĞINI ÖNCEDEN SÖYLÜYOR.
 *
 * "İlana dönüştür" ifadesi tek başına yayınlanacağı izlenimi veriyor.
 * Oluşan ilan TASLAK ve EİDS alanları boş olduğu için yayına alınamıyor;
 * bu, düğmenin yanında yazılı olmak zorunda. Yazılı olmasaydı ilk
 * tıklamada "ilan yayına çıktı mı?" diye panelde arama yapılırdı.
 *
 * ⚠️ İKİNCİ KEZ TIKLANAMAZ. Zaten ilan varsa düğme yerine bağlantı
 * görünüyor: iki taslak ilan, hangisinin gerçek olduğu sorulamayan bir
 * çift kayıt demekti. Kapı sunucuda da var (`panelEylemleri.ts`) —
 * arayüzde gizlemek bir kolaylık, kural değil.
 * ─────────────────────────────────────────────────────────────────────────
 */
export default function BasvuruIlanaDonusturIstemci({
  basvuruId,
  mevcutIlanId,
  mahalleVar,
  adminYolu,
}: {
  basvuruId: number
  mevcutIlanId: number | null
  mahalleVar: boolean
  adminYolu: string
}) {
  const [sonuc, setSonuc] = useState<{ metin: string; hata: boolean } | null>(null)
  const [olusanId, setOlusanId] = useState<number | null>(mevcutIlanId)
  const [calisiyor, gecis] = useTransition()

  if (olusanId !== null) {
    return (
      <div className="basvuru-donustur">
        <p className="basvuru-sonuc">
          Bu başvuru için taslak ilan var:{' '}
          <a href={`${adminYolu}/collections/ilanlar/${olusanId}`}>#{olusanId}</a>
        </p>
        <p className="basvuru-kart-not">
          ⚠️ İkinci bir taslak üretilmiyor. Yeni bir ilan gerekiyorsa önce bu bağı temizlemek
          gerekir.
        </p>
      </div>
    )
  }

  return (
    <div className="basvuru-donustur">
      <button
        type="button"
        className="basvuru-donustur-dugme"
        disabled={calisiyor || !mahalleVar}
        onClick={() =>
          gecis(async () => {
            const cevap = await basvuruyuIlanaDonustur(basvuruId)
            setSonuc({
              metin: cevap.mesaj ?? (cevap.basarili ? 'Taslak ilan oluşturuldu.' : 'Başarısız.'),
              hata: !cevap.basarili,
            })
            if (cevap.basarili && cevap.ilanId !== undefined) setOlusanId(cevap.ilanId)
          })
        }
      >
        {calisiyor ? 'Oluşturuluyor…' : 'Taslak ilana dönüştür'}
      </button>

      {/*
        ⚠️ PASİF DÜĞMENİN SEBEBİ YAZILI. Sebebi söylemeyen pasif bir
        düğme, kullanıcıya "bozuk" diye okunuyor.
      */}
      {!mahalleVar ? (
        <p className="basvuru-sonuc hata">
          Başvuruda sistemde kayıtlı bir mahalle yok (mülk sahibi &ldquo;listede yok&rdquo; yazmış).
          İlan açmadan önce Taşınmaz sekmesindeki Mahalle alanını doldurun.
        </p>
      ) : (
        <p className="basvuru-kart-not">
          Oluşan ilan <strong>taslak</strong> olur ve EİDS alanları boş olduğu için yayına alınamaz.
          Fotoğraflar taşınmaz — karantinadan tek tek onaylamanız gerekir.
        </p>
      )}

      {sonuc !== null ? (
        <p className={sonuc.hata ? 'basvuru-sonuc hata' : 'basvuru-sonuc'} role="status">
          {sonuc.metin}
        </p>
      ) : null}
    </div>
  )
}
