import type { UIFieldServerProps } from 'payload'

import BasvuruFotograflariIstemci, { type KarantinaGorseli } from './BasvuruFotograflariIstemci'

/**
 * Karantinadaki başvuru fotoğraflarının sunucu kabuğu.
 *
 * ⚠️ TEK İŞİ KAYITLARI OKUMAK. Payload'ın `join` alanı listeyi zaten
 * çiziyor ama ham bir ilişki listesi olarak: önizleme yok, "kütüphaneye
 * al" düğmesi yok ve en önemlisi "bu dosyada GPS vardı ve silindi"
 * bilgisi yok. Yönetici fotoğrafı görmeden onaylayamaz.
 *
 * ⚠️ Oturum kapısı gövdede ZORUNLU — özel alan bileşenleri oturumsuz da
 * çalışıyor.
 *
 * ⚠️ `overrideAccess: true` KULLANILIYOR ama kapı yukarıda: bileşen
 * yalnızca oturumlu kullanıcıya çiziliyor ve karantina koleksiyonunun
 * okuması `yalnizcaPanel`. Payload'ın kendi erişim kuralıyla okumak da
 * çalışırdı; burada `true` olması, alan bileşeninin istek bağlamını
 * taşımamasından kaynaklanan sessiz boş listeleri önlüyor.
 */
export default async function BasvuruFotograflari({ data, payload, user }: UIFieldServerProps) {
  if (!user) return null

  if (data?.id === undefined || data.id === null) {
    return null
  }

  const sonuc = await payload.find({
    collection: 'basvuru-gorselleri',
    where: { basvuru: { equals: data.id } },
    sort: 'createdAt',
    limit: 20,
    depth: 0,
    overrideAccess: true,
  })

  const gorseller: KarantinaGorseli[] = sonuc.docs.map((kayit) => ({
    id: Number(kayit.id),
    /**
     * ⚠️ ADRES PAYLOAD'IN KENDİ DOSYA UCU — statik bir yol değil.
     * O uç koleksiyonun `read` kuralını uyguluyor, yani bu önizleme
     * yalnızca oturumlu panelde yükleniyor; aynı adres oturumsuz
     * istendiğinde dosya gelmiyor.
     */
    url: typeof kayit.url === 'string' ? kayit.url : '',
    gonderilenAd: typeof kayit.gonderilenAd === 'string' ? kayit.gonderilenAd : '',
    islemNotu: typeof kayit.islemNotu === 'string' ? kayit.islemNotu : '',
    durum: typeof kayit.durum === 'string' ? kayit.durum : 'karantina',
  }))

  return <BasvuruFotograflariIstemci gorseller={gorseller} />
}
