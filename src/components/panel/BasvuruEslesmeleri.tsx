import type { UIFieldServerProps } from 'payload'

import './talepEslesmeleri.css'

import { whatsappBaglantisi } from '@/lib/bicimlendirme'
import { TALEP_DURUMLARI } from '@/lib/secenekler'
import { ilanaEslestir } from '@/lib/veri/crmEslestirme'

/**
 * Portföy başvurusunda "bu mülkü arayan var mı?" listesi.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ ÜÇÜNCÜ BİR MOTOR YAZILMADI — MEVCUT TERS EŞLEŞTİRME ÇAĞRILIYOR.
 *
 * `ilanaEslestir()` bir ilanı alıp "buna kim uyar?" sorusunu cevaplıyor.
 * Bir portföy başvurusu, eşleştirme açısından henüz yayınlanmamış bir
 * ilandır: aynı altı ölçüt (tip, kategori, fiyat, mahalle, oda, m²)
 * başvuruda da var. Dolayısıyla yapılacak tek şey başvuruyu o şekle
 * sokmak.
 *
 * İkinci bir puanlama yazmak cazipti ("başvuru tarafında ağırlıklar
 * farklı olmalı"). Yanlış olurdu ve bu depoda aynı karar bir kez daha
 * verilmiş: iki motorun aynı çiftte farklı puan verdiği gün hangisinin
 * doğru olduğu sorulamaz hâle gelir ve panelde iki sayı gören kişi
 * ikisine de güvenmez.
 *
 * ⚠️ BU EKRAN BİR SATIŞ ARACI DEĞİL, BİR GÖRÜŞME HAZIRLIĞI. Mülk sahibini
 * ararken "mülkünüze uyan üç aktif talebimiz var" diyebilmek, yetki
 * sözleşmesi konuşmasının en güçlü argümanı — ve rakamı uydurmadan
 * söylemenin tek yolu.
 *
 * ⚠️ FİYAT BEKLENTİSİ BİR DEĞERLEME DEĞİL. Eşleştirme onu fiyat olarak
 * kullanıyor çünkü elimizdeki tek sayı o; bütçe uyumu bu yüzden
 * yaklaşık ve ekranda yazılı.
 * ─────────────────────────────────────────────────────────────────────────
 */

const DURUM_ETIKETI = new Map<string, string>(TALEP_DURUMLARI.map((d) => [d.value, d.label]))

/**
 * Önceden doldurulmuş WhatsApp metni.
 *
 * ⚠️ METİN HENÜZ VAR OLMAYAN BİR İLANI ANLATMIYOR. Başvuru bir ilan
 * değil; "portföyümüze girebilecek bir taşınmaz var" demek de müşteriye
 * olmayan bir şeyi vaat etmek olurdu. Cümle yalnızca soruyor.
 *
 * ⚠️ Adres YOK çünkü yayınlanmış bir sayfa yok. Fiyat da yok — mülk
 * sahibinin beklentisi bağlayıcı bir teklif değil.
 */
function mesajKur(ad: string | null): string {
  const hitap = ad === null || ad.trim() === '' ? 'Merhaba' : `Merhaba ${ad.split(' ')[0]}`
  return (
    `${hitap}, aradığınız ölçütlere uyabilecek bir taşınmaz için görüşme yapıyoruz. ` +
    'İlgilenir misiniz?'
  )
}

export default async function BasvuruEslesmeleri({ data, payload, user }: UIFieldServerProps) {
  /**
   * ⚠️ Oturum kapısı gövdede ZORUNLU (CLAUDE.md). Payload özel alan
   * bileşenlerini oturumsuz da çalıştırıyor; bu kapı olmadan müşteri adı
   * ve telefonu sunucu bileşeni yükünde dışarı sızardı.
   */
  if (!user) return null

  if (data?.id === undefined || data.id === null) {
    return (
      <div className="talep-eslesme">
        <p className="talep-eslesme-bos">Eşleşmeler başvuru kaydedildikten sonra hesaplanır.</p>
      </div>
    )
  }

  /**
   * ⚠️ BAŞVURU, EŞLEŞTİRME MOTORUNUN BEKLEDİĞİ ŞEKLE SOKULUYOR.
   * `portfoyTuru` değerleri (`konut`/`isyeri`/`arsa`/`depo`) ilan
   * kategorileriyle BİREBİR aynı; çeviri tablosu gerekmedi ve
   * gerekmemesi için seçenekler o listeden türetildi.
   */
  const { eslesmeler, havuzBoyutu } = await ilanaEslestir(payload, {
    id: data.id,
    baslik: typeof data.ozet === 'string' ? data.ozet : 'başvuru',
    tip: typeof data.islemTuru === 'string' ? data.islemTuru : null,
    kategori: typeof data.portfoyTuru === 'string' ? data.portfoyTuru : null,
    fiyat: typeof data.fiyatBeklentisi === 'number' ? data.fiyatBeklentisi : null,
    mahalle: data.mahalle,
    odaSayisi: typeof data.odaSayisi === 'string' ? data.odaSayisi : null,
    brutM2: typeof data.brutM2 === 'number' ? data.brutM2 : null,
  })

  const adminYolu = payload.config.routes.admin

  if (eslesmeler.length === 0) {
    /**
     * ⚠️ İKİ FARKLI BOŞLUK, İKİ FARKLI İŞ — düz ve ters yöndeki ayrımın
     * aynısı. "Hiç açık talep yok" → yapılacak iş talep toplamak.
     * "Hiçbiri uymuyor" → yapılacak iş bu mülkü başka kanaldan duyurmak.
     */
    return (
      <div className="talep-eslesme">
        <p className="talep-eslesme-bos">
          {havuzBoyutu === 0
            ? 'Açık talep yok — eşleştirilecek bir şey bulunmuyor. (Kazanıldı ve kaybedildi ' +
              'durumundaki kayıtlar havuza girmez.)'
            : `${havuzBoyutu} açık talebin hiçbiri bu mülke uymadı. Başvurudaki fiyat ` +
              'beklentisi, mahalle ve oda sayısı alanlarını doldurmak eşleştirmeyi ' +
              'keskinleştirir.'}
        </p>
      </div>
    )
  }

  return (
    <div className="talep-eslesme">
      <p className="talep-eslesme-not">
        {eslesmeler.length} öneri · {havuzBoyutu} açık talep tarandı. Mülk sahibini ararken
        &ldquo;mülkünüze uyabilecek {eslesmeler.length} aktif talebimiz var&rdquo; diyebilirsiniz —
        rakam uydurulmuş değil.
      </p>

      <ul className="talep-eslesme-liste">
        {eslesmeler.map((eslesme) => {
          const wa = whatsappBaglantisi(eslesme.telefon, mesajKur(eslesme.adSoyad))

          return (
            <li key={eslesme.talepId} className="talep-eslesme-satir">
              <span className="talep-eslesme-puan" aria-label={`Uyum oranı yüzde ${eslesme.puan}`}>
                %{eslesme.puan}
              </span>

              <div className="talep-eslesme-govde">
                <a
                  className="talep-eslesme-baslik"
                  href={`${adminYolu}/collections/talepler/${eslesme.talepId}`}
                >
                  {eslesme.adSoyad ?? `Talep #${eslesme.talepId}`}
                </a>
                <p className="talep-eslesme-gerekce">
                  {eslesme.gerekce}
                  {eslesme.durum === null
                    ? null
                    : ` · ${DURUM_ETIKETI.get(eslesme.durum) ?? eslesme.durum}`}
                </p>

                {wa === null ? (
                  <p className="talep-eslesme-gerekce">Telefon kayıtlı değil.</p>
                ) : (
                  <a
                    className="talep-eslesme-wa"
                    href={wa}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    WhatsApp&apos;ta aç (yeni sekmede)
                  </a>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      <p className="talep-eslesme-not">
        ⚠️ Bütçe uyumu <strong>mülk sahibinin beklentisine</strong> göre hesaplandı; o bir değerleme
        değil. Henüz yayınlanmış bir ilan olmadığı için mesaj metninde ne adres ne fiyat var —
        müşteriye olmayan bir sayfayı göstermek olurdu.
      </p>
    </div>
  )
}
