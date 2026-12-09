import type { UIFieldServerProps } from 'payload'

import BasvuruIlanaDonusturIstemci from './BasvuruIlanaDonusturIstemci'

/**
 * "İlana dönüştür" düğmesinin sunucu kabuğu.
 *
 * ⚠️ DÜĞME YALNIZCA YÖNETİCİDE. Danışman başvuruyu okuyor ama ilan
 * açamıyor: taslak bile olsa bir ilan kaydı açmak, portföyün sayıldığı
 * yere kayıt eklemek demek ve geri alınması silme gerektiriyor — silme de
 * yalnızca yöneticide.
 *
 * ⚠️ Oturum kapısı gövdede ZORUNLU.
 */
export default function BasvuruIlanaDonustur({ data, payload, user }: UIFieldServerProps) {
  if (!user) return null
  if ((user as { rol?: string }).rol !== 'yonetici') return null

  const id = typeof data?.id === 'number' ? data.id : null
  if (id === null) return null

  const mevcut = data?.olusanIlan
  const mevcutId =
    mevcut === null || mevcut === undefined
      ? null
      : typeof mevcut === 'object'
        ? Number((mevcut as { id: unknown }).id)
        : Number(mevcut)

  const mahalleVar = data?.mahalle !== null && data?.mahalle !== undefined

  return (
    <BasvuruIlanaDonusturIstemci
      basvuruId={id}
      mevcutIlanId={mevcutId !== null && Number.isFinite(mevcutId) ? mevcutId : null}
      mahalleVar={mahalleVar}
      adminYolu={payload.config.routes.admin}
    />
  )
}
