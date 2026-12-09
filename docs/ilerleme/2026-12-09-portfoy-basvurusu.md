# 9 Aralık 2026 — Portföy başvuru formu (mülk sahibi başvurusu)

Rakip bir ofisin akışına karşılık: mülk sahibi siteden kendi mülkünü
portföye sunuyor. Kod yazmadan önce rapor istendi; rapor üç soruyu
cevapladı ve iki karar Aslıhan'a bırakıldı.

---

## Mimari karar: yeni koleksiyon

`portfoy-basvurulari`. `Talepler` genişletilmedi — beş gerekçe, dördü
kodda zaten verilmiş bir karar:

1. **Skorlama anlamsız olurdu.** `Talepler` her kaydetmede
   `talepSkorla()` çalıştırıyor ve bileşenleri ALICI niyetine göre
   (bütçe aralığı, mesaj ayrıntısı, talep tipi). Mülk sahibi
   başvurusunda o motor sayı üretir ama hiçbir şey ölçmez.
   `DanismanBasvurulari` tam bu gerekçeyle ayrılmış ve kodda yazılı.
2. **Huni farklı ve ortasında yasal bir kapı var** (yetkilendirme
   sözleşmesi). `TALEP_DURUMLARI` bir alıcıyı izliyor; birleştirmek her
   müşteri talebinin açılır menüsüne "yetki bekleniyor" koymak olurdu.
3. **KVKK veri kategorisi ve amacı farklı** — alıcının iletişim bilgisi
   ile mülk sahibinin ADRESİ ve FOTOĞRAFLARI aynı kategori değil.
4. **Alan şekli** — `Talepler`e on sütun daha, satırların neredeyse
   tamamında boş.
5. **CRM listesi** — müşteri talepleriyle mülk sahibi başvuruları aynı
   listede görünürdü.

⚠️ **Ama kopyalanmadı, yeniden kullanıldı:** `saklamaBitisi()`, erişim
yardımcıları, Turnstile + bal küpü + hız sınırı + Zod zinciri ve
eşleştirme motoru. "Bu mülkü arayan var mı?" sekmesi **mevcut
`ilanaEslestir()` çağrısı** — üçüncü bir puanlama yazılmadı, çünkü iki
motorun aynı çiftte farklı puan verdiği gün hangisinin doğru olduğu
sorulamaz hâle gelir.

## ⚠️ Değerleme sihirbazıyla çakışma: gerçekti ve büyüktü

`Degerlemeler` koleksiyonu **zaten** mahalle, brüt m², oda, kat, bina
yaşı, yapı durumu, adres notu ve opsiyonel iletişim topluyordu — ve durum
akışının son adımlarından biri **`portfoye_alindi`**. Yani "mülk sahibi
mülkünü sunuyor" akışı, değerleme aracının yan ürünü olarak yarısı
yazılmış durumdaydı. Alan örtüşmesi ~%70.

Ayrı tutuldular, ama **sınır ilan edilmiş bir sınır** oldu:

| | `/degerleme` | `/portfoye-ekle` |
| --- | --- | --- |
| Ne | **Araç** | **Başvuru** |
| Sonuç | Duvarsız, anında | Yok — süreç başlıyor |
| İletişim | Opsiyonel | **Zorunlu** |
| Kayıt ne demek | Bir **sinyal** | Bir **taahhüt** |

Ayıran şey alanlar değil **verilen söz**. Birleştirmek, iletişimi zorunlu
kılan bir akışı "sonucu kilitlemiyoruz" garantisiyle (kural 6b) aynı
tabloya koymak olurdu.

⚠️ **Örtüşme gerçek olduğu için köprü VERİ TAŞIYOR.** Değerlemeden gelen
ziyaretçinin mahallesi, m²'si, katı ve bina yaşı başvuru formunda önceden
dolu geliyor ve ayrıntı bölümü **açık** başlıyor — taşındığı görünmezse
köprünün bütün faydası kaybolurdu. Adres SONUÇ değil **GİRDİ** taşıyor;
rapor adreslerindeki kuralın aynısı.

---

## Aslıhan'ın iki kararı

### 1. Fotoğraf: tam yükleme (önerimin tersi)

Önerim "v1'de almayalım, WhatsApp'a yönlendirelim" idi; karar **tam
yükleme + karantina + EXIF temizliği** oldu. Yapıldı, altı şartın altısı
ayrı yerde zorlanıyor:

| Şart | Nerede |
| --- | --- |
| 10 dosya / 8 MB | Sayım **veritabanından**, biletten değil |
| MIME sunucuda | `imzaTur.ts` — baytlara bakıyor, beyana değil |
| EXIF temizliği | `exif.ts` — dosya **çözülüp baştan yazılıyor** |
| Karantina | Ayrı koleksiyon, `read: kimseOkuyamaz` |
| Çalıştırılabilir yol yok | Payload rota işleyicisi, statik kök değil |
| Rastgele ad | `guvenliDosyaAdi()` |

⚠️ **EXIF maddesi şartnamede yazıldığından kötüydü.** Ölçüldü: `sharp`
yeniden boyutlandırırken metadata'yı düşürüyor, yani türevler
(`kucuk/orta/buyuk`) temiz. Ama **Payload orijinal dosyayı yüklendiği
gibi diske yazıyor** ve orijinal aynı adres uzayından servis ediliyor.
Hiçbir şey yapmasak GPS orijinalde hayatta kalırdı. Bu yüzden temizlik
orijinali de kapsıyor: dosya çözülüp baştan yazılıyor.

Yan faydası büyük: **poliglot dosya da temizleniyor.** Görselin arkasına
eklenmiş bir arşiv imza süzgecinden geçer (başlık gerçekten JPEG); onu
yakalayan şey yeniden kodlama — çıktıda yalnızca piksellerden üretilen
baytlar var. Test bunu ölçüyor.

⚠️ **YÖN bilgisi piksele taşınıyor** (`rotate()`). EXIF silinirken
`Orientation` da gidiyor; bu olmadan temizlik, yan çekilmiş fotoğrafları
yatık gösteren bir gerileme olurdu.

### 2. Değerlemelerin KVKK boşluğu: bu PR'da anonimleştirilerek kapatıldı

Raporda bildirdiğim boşluk: `Degerlemeler` `saklamaBitis` yazıyor ve
alanı indeksliyor ama `kvkk-sil` onu **hiç kapsamıyordu**. İletişim
bilgisi bırakılmış değerleme kayıtları süresiz saklanıyordu ve hiçbir
belgede bunun bilinçli olduğuna dair not yoktu.

Düzeltme **silmek değil anonimleştirmek**: ad/telefon/e-posta siliniyor,
mahalle + m² sinyali kalıyor. Kaydı tümden silmek, kişisel veri olmayan
bir piyasa sinyalini KVKK gerekçesiyle yok etmek olurdu — ve koleksiyonun
kendi yorumu o sinyalin değerli olduğunu zaten söylüyor.

---

## ⚠️ Yol üstünde çıkan beş bulgu

### 1. HEIC KABUL EDİLEMİYOR — ve raporumu düzeltti

Şartname "jpeg/png/webp/heic" diyor. Raporda "HEIC tutarsızlığını
düzelteceğim, `Medya.mimeTypes`e ekleyeceğim" demiştim. **Yanlıştı.**

Ölçüldü: kurulu `sharp` 0.34.4 / libvips 8.17.2 ikilisinde HEIF
kapsayıcısının yalnızca **AVIF** kodeği okunabiliyor —
`sharp.format.heif.input.fileSuffix` → `['.avif']`. Apple'ın HEIC'i HEVC
kullanıyor ve libvips'te HEVC kod çözücüsü yok. Sonucu üç katlı: EXIF
temizliği yapılamaz (çözüp yeniden kodlamak gerekiyor), Payload türev
üretemez, ilan sayfası gösteremez.

Yani doğru düzeltme HEIC'i **kabul listesinden çıkarmak**:
`lib/medya/eylemler.ts` onu kabul ediyordu ama `Medya.upload.mimeTypes`
etmiyordu — iPhone'dan yükleyen kişi benim süzgecimi geçip Payload
tarafından anlamsız bir hatayla reddediliyordu.

⚠️ Pratikte kayıp küçük: iOS Safari `<input type="file">` ile yükleme
yaparken HEIC'i JPEG'e çeviriyor. Ve reddedilen dosya için mesaj **ne
yapacağını söylüyor**: *"Ayarlar → Kamera → Biçimler → En Uyumlu"*.

### 2. Turnstile jetonu tek kullanımlık — akış buna göre kuruldu

"Turnstile başarılı olmadan yükleme başlamasın" şartının düz çözümü her
yükleme isteğine jeton koymaktı ve **çalışmaz**: Cloudflare jetonu bir
kez doğruluyor, ikincide `timeout-or-duplicate` dönüyor. On fotoğrafta
birincisi geçer, dokuzu reddedilirdi.

İkinci seçenek on dosyayı tek formda göndermekti: 10 × 8 MB = 80 MB tek
gövde, canlı siteyle aynı 3,3 GB RAM'de.

Seçilen akış — ve sırası bir **dönüşüm** kararı:

```
1. Form gönderilir → Turnstile BİR KEZ → başvuru KAYDEDİLİR
2. Sunucu, o başvuruya bağlı imzalı bir bilet döner (HMAC, 30 dk)
3. Fotoğraflar tek tek, bileti göstererek yüklenir
```

Yani fotoğraf yükleme başvurunun **önünde değil arkasında**. Bir fotoğraf
yüklenemezse başvuru yine kayıtlı ve mülk sahibine ulaşılabilir.

⚠️ Bilet sunucuda **durum tutmuyor** (kendi kendini doğruluyor) ve sayı/
bayt bütçesi **veritabanından** sayılıyor — bilete yazılan bir sayaç
istemcide tutulurdu.

### 3. ⚠️ `Ilanlar` yayındayken HERKESE AÇIK okunuyor

`yayindakileriHerkesOkur`: ilan yayına alındığı an kaydın **bütün
alanları** oturumsuz bir REST isteğiyle okunabiliyor
(`/api/ilanlar?where[durum][equals]=yayinda`).

İlk tasarımda mülk sahibinin adını, telefonunu ve açıklamasını bir "iç
not" alanına yazacaktım. O alan yayın gününde internete açılırdı — alan
adının "iç not" olması hiçbir şey değiştirmiyor; **alan seviyesinde
erişim kuralı yoksa alan halka açıktır.**

Yapılan: ilana hiçbir kişisel veri kopyalanmıyor, yalnızca
`kaynakBasvuru` **bağı** kuruluyor. Bağ iki yönlü olmak zorundaydı
(şartnamenin şartı) ve bir referans, veri değil.

> ⚠️ Aynı sebeple `Ilanlar.belgeNotu` da yayındaki ilanlarda herkese açık
> okunabiliyor. Bugün oraya kişisel veri yazılmıyor ama alan bunu
> engellemiyor — KVKK notuna madde olarak yazıldı, bu işin kapsamı
> dışında.

### 4. ⚠️ Göçte NOT NULL / SET NULL çelişkisi

Payload ilişki alanı için `ON DELETE set null` üretiyor ama `basvuru`
alanı `required: true`, yani sütun `NOT NULL`:

```sql
"basvuru_id" integer NOT NULL
... ON DELETE set null
```

İkisi bir arada çelişki. Kanca olmadan iki şey birden bozuktu:

- **`kvkk-sil` fotoğraflı her başvuruda ÇÖKERDİ** — saklama süresi dolan
  kişisel veri silinmez ve bunu kimse fark etmez (görev raporu hata
  yazar, kimse okumaz);
- yönetici panelden bir başvuruyu silemez, sebebi anlaşılmayan bir
  veritabanı hatası alırdı.

Çözüm `beforeDelete` kancası: fotoğraflar önce siliniyor. Göç dosyasını
elle düzenlemek de bir çözüm olurdu ama Payload'ın bir sonraki şema
üretimi onu geri alırdı.

⚠️ Duman testinin temizlik adımı aynı zamanda bu kancanın **çalıştığının
kanıtı**: kanca olmasa silme HTTP hatasıyla düşerdi ve tur bunu
raporluyor.

### 5. Zod şeması eksik alanda çevirisi olmayan hata veriyordu

Opsiyonel alanlar (`portfoyTuru`, `brutM2`, `odaSayisi`…)
`z.union([z.literal(''), …])` ile yazılmıştı. Anahtar FormData'da hiç
bulunmadığında iki daldan hiçbirine uymuyor ve kullanıcıya **"Invalid
input"** yazıyordu — isteğe bağlı bir alanı boş bıraktığı için.

Üretimde fark edilmiyordu çünkü sunucu eylemi her alanı `?? ''` ile
gönderiyor. Yani kusur **tek bir çağrı yerinin savunmasına** bağlıydı;
şemanın kendisi kırılgandı. Birim testi yakaladı.

⚠️ Düzeltme `.optional()`: Zod 4'te bir anahtarın "gönderilmemiş
olabilirliği" birleşimin içindeki `undefined` dalından değil şemanın
`optional` olmasından geliyor — ilk denemem (`z.undefined()` dalı
eklemek) işe yaramadı.

---

## Giriş noktası

- **Başlıkta ikinci altın CTA YOK.** Kodda bunun için yazılmış bir karar
  var: *"Değerleme menüden çıktı: sağdaki dolu adaçayı butonu aynı
  sayfaya götürüyor ve iki kez listelemek butonun vurgusunu düşürürdü."*
- **Portföy mega menüsüne 5. giriş** — "Mülkünüzü portföye ekleyin". Üst
  menü 8 öğede kaldı; anlamsal yeri de burası (bölümün adı Portföy, iş
  portföye eklemek).
- **`uc_yol` bölümüne 4. kart.** ⚠️ Bölüm anahtarı `uc_yol` **değişmedi**
  — anahtar panelde kayıtlı sıra listesinde duruyor ve değiştirmek
  Aslıhan'ın sırasından o satırı düşürüp bölümü sona atardı. Değişen
  yalnızca görünen başlık ve panel etiketi; anahtar bir kimlik, bir sayı
  değil. Kart `portfoye_ekle` bölümü açıkken çiziliyor.
- **Yeni bölüm anahtarı** `portfoye_ekle`, **varsayılan AÇIK** —
  `danisman_ol`un tersine. Portföy edinme motorunun kendisi; kapalıyken
  mülk sahibi için siteye giriş kapısı kalmıyor. Kapatma gerekçesi
  işletme (başvuruya bakılamayacak dönem), yayın değil.
- **Slug `/portfoye-ekle`.** Form hem satılık hem kiralık alıyor;
  `/evimi-satmak-istiyorum` gibi bir slug formun yarısını yanlış
  tanıtırdı. SEO ağırlığı `<title>` ve H1'de.

## Onay ekranı

⚠️ **"Genellikle 1 iş günü içinde" cümlesi KODA GÖMÜLMEDİ.** Şartnamenin
şartı: *"Söz verdiğiniz süreyi tutabileceğinizden emin olun —
tutamazsanız bu cümleyi koymayın."* O sözü Aslıhan adına biz veremezdik.
Metin `KurumsalBilgiler.basvuruYanitSuresi` alanından geliyor,
**varsayılanı yok** ve boşken onay ekranı hiçbir süre vaadi
göstermiyor.

Ekranda ayrıca: başvuru numarası, yetki belgesi numarası (panelde
doluysa), fotoğraf yükleme alanı ve ana sayfaya dönüş.

⚠️ **Otomatik e-posta gitmiyor (SMTP yok)** — ekranda bundan söz
edilmiyor. Ama panelde bildirim VAR ve danışmana da gösteriliyor: onay
ekranındaki "iletişime geçeceğiz" cümlesi bir taahhüt ve o şerit onu
tutmanın tek mekanizması.

## Panel

- Durum akışı: `yeni → görüşüldü → yetki bekleniyor → ilana dönüştü →
  vazgeçildi`
- **"Taslak ilana dönüştür"** düğmesi (yalnızca yönetici). Oluşan ilan
  **daima taslak**; `durum` sabit yazılı, başvurudan ya da istemciden
  okunmuyor. EİDS alanları doldurulmuyor — mevcut kanca yayını zaten
  engelliyor ve **ikinci bir yayın yolu açılmadı**. İkinci kez
  çağrılamıyor.
- **Karantina fotoğraf onayı**: "Kütüphaneye al" / "Reddet". Silme
  düğmesi bilinçli olarak yok. ⚠️ Kütüphaneye almak, ilana **eklemek
  değil** — kapak sırası ve görsel bütçesi kararı Aslıhan'ın.
- **"Bu mülkü arayan var mı?"** sekmesi — mevcut ters eşleştirme motoru.
  Mülk sahibini ararken *"mülkünüze uyabilecek üç aktif talebimiz var"*
  diyebilmek, yetki sözleşmesi konuşmasının en güçlü argümanı ve rakamı
  uydurmadan söylemenin tek yolu.

---

## Dosya özeti

| Dosya | Ne |
| --- | --- |
| `lib/medya/imzaTur.ts` | **yeni** — içerikten tür tanıma (9 tür, red gerekçeleri) |
| `lib/medya/exif.ts` | **yeni** — EXIF temizliği, yeniden kodlama, bomba koruması |
| `lib/basvuru/izin.ts` | **yeni** — HMAC yükleme bileti, dosya adı güvenliği |
| `lib/basvuru/sema.ts` | **yeni** — Zod, üç zorunlu alan |
| `lib/basvuru/panelEylemleri.ts` | **yeni** — ilana dönüştür, fotoğraf onayı |
| `collections/PortfoyBasvurulari.ts` | **yeni** — kayıt + `beforeDelete` kancası |
| `collections/BasvuruGorselleri.ts` | **yeni** — karantina |
| `app/(site)/portfoye-ekle/` | **yeni** — sayfa + eylemler |
| `components/basvuru/PortfoyBasvuruFormu.tsx` | **yeni** — form + onay ekranı + yükleme |
| `components/panel/Basvuru*.tsx` | **yeni** — üç panel bileşeni |
| `collections/Ilanlar.ts` | `kaynakBasvuru` bağı |
| `lib/medya/eylemler.ts` | HEIC çıkarıldı, tür içerikten doğrulanıyor |
| `lib/bakim/gorevler.ts` | başvurular silinir, değerlemeler anonimleşir |
| `lib/bildirim/motor.ts` | yeni başvuru bildirimi |
| `lib/gezinme.ts` · `lib/siteBolumleri.ts` · `app/(site)/page.tsx` | menü, bölüm, 4. kart |
| `components/degerleme/DegerlemeSihirbazi.tsx` | köprü (girdi taşıyor) |
| `globals/KurumsalBilgiler.ts` | `basvuruYanitSuresi` |
| `next.config.ts` | `serverActions.bodySizeLimit: '9mb'` |
| `docs/KVKK-ANALITIK.md` | §4c + beş yeni avukat sorusu |

## Testler

- `lib/medya/exif.test.ts` — **15 iddia, ölçerek**: gerçek EXIF'li görsel
  üretilip temizlikten sonra metadata tekrar okunuyor; yön taşıma,
  poliglot temizliği, HEIC reddi, boyut sınırı.
- `lib/basvuru/basvuru.test.ts` — **62 iddia**: bilet kurcalama (başka
  başvuruya yükleme denemesi), `timingSafeEqual`, dosya adı yol geçişi,
  Zod, dört koruma katmanı, karantina erişimi, kişisel veri sınırları,
  ikinci yayın yolunun yokluğu, iki akışın ayrılığı.
- `scripts/gezinme-dumani.mjs` — **6. ve 7. adım**: gerçek tarayıcıda
  form doldurup gönderme (kayıt REST ile doğrulanıyor) ve ⚠️ **karantina
  dosyasının oturumsuz indirilemediği**. İkincisi kaynaktan asla
  doğrulanamaz: `read` kuralının Payload'ın dosya ucunda gerçekten
  uygulandığını yalnızca canlı istek gösterir.

`pnpm typecheck && pnpm lint && pnpm test` → temiz.
