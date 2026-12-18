# ExamTracker

Sınava hazırlanan öğrencinin çalışma süresini, haftalık planını, video ve soru hedeflerini, konularını ve deneme sonuçlarını tek yerde takip ettiği web uygulaması. Koç/yönetici (admin) hesabı öğrencilerin haftasını inceleyebilir, plan yükleyebilir ve hesaplarına geçiş yapabilir.

**Teknolojiler:** React 19 · TypeScript · Vite 8 · Tailwind CSS 4 · Zustand · Supabase (Auth, Postgres, RLS, Edge Function) · Recharts · Cloudflare Workers (statik dosya + SPA yönlendirme)

---

## İçindekiler

- [Özellikler](#özellikler)
- [Kurulum](#kurulum)
- [Veritabanı (Supabase)](#veritabanı-supabase)
- [Testler](#testler)
- [Dağıtım](#dağıtım)
- [Proje yapısı](#proje-yapısı)
- [Sık karşılaşılan durumlar](#sık-karşılaşılan-durumlar)

---

## Özellikler

### Dashboard
Karolardan oluşan (bento) pano: bugünün hedefi ve görev listesi (çalışılan süreye göre biten görevler işaretlenir), seri, haftalık grafik ve tempo, soru hedefi, ders haritası, dünün tekrarı ve isteğe bağlı “Birlikte ilerliyoruz” topluluk bölümü. Mavi karonun “⋯” menüsünden ne göstereceği seçilir (sınav geri sayımı, bugünkü süre, haftalık tempo, bugünkü soru, en verimli gün, seri); seçim tarayıcıda saklanır. Plansız çalışma buradan da başlatılabilir.

### Haftalık Plan
- Hafta seçici, **Bu hafta** kısayolu ve haftalık özet (toplam süre, çalışma sayısı, aktif gün).
- Gün sekmelerinde bugün vurgulanır; her günün altında planlanan süreye göre doluluk çubuğu bulunur. Ayarlardaki dinlenme günü kapalı görünür.
- Satırlar sınav rengiyle işaretlenir; video planındaki dersler de aynı listede görünür.
- **Yeni çalışma** formunda sınav ve ders çiplerle seçilir, kaynak ve not isteğe bağlıdır, süre hazır seçeneklerle (15 dk – 2 sa) veya elle girilir. Ekleme sonrası sınav seçimi korunur. Form mobilde de kullanılabilir.
- **Geçen haftayı kopyala** (onaylı; mevcut maddeler korunur). “⋯” menüsünde örnek plan yükleme.

### Çalışma alanı
- Üstte tek satırlık oturum özeti (ör. *Odak · Uzun Pomodoro — 50 dk odak · 10 dk mola*). **Mod / sayaç değiştir** ile açılan panelde:
  - **Odak:** hazır Pomodoro sayaçları veya **Kesintisiz** odak (blok süresi seçilir),
  - **Kronometre:** süre sınırı olmadan,
  - **Soru çöz:** süre tutulur, bitince doğru/yanlış/boş girilir,
  - **Deneme çöz:** süreli deneme ekranına geçer.
  Seçim yapınca panel kapanır.
- **Planlı görev**: soldaki listeden bugünün video, haftalık plan ve soru görevleri seçilir. Önceki/sonraki günlerin planı önizlenebilir. Telefonda liste **Görev seç** düğmesiyle alttan açılan bir panelde gelir; görev seçince kapanır.
- **Serbest çalışma**: sınav ve ders çiplerle seçilir; son çalışılan dersler kısayol olarak görünür. Dersin video listesi varsa oynatma listesi seçilebilir.
- **Hazır sayaçlar:** Ayarlar → Pomodoro’dan ad, odak (1–180 dk) ve mola (0–60 dk) ile en fazla 20 sayaç. Seçim hesapta saklanır, Dashboard da aynı seçimi kullanır; aktif/duraklatılmış oturumun süresi değişmez. Ek SQL gerekmez.
- **Oturum kurtarma:** Sekme kapanır veya yenilenirse süre kaybolmaz; kaydedilemeyen oturum onay bekler, aynı oturum iki kez sayılmaz.
- **Çalışma ekle:** Geçmiş tarihli manuel oturum girişi.

### Video planı
- İki görünüm, özet kartındaki **Günlük | Haftalık** düğmesiyle seçilir (seçim cihazda hatırlanır). Üstteki özet haftanın izlenen/toplam videosunu, toplam ve kalan süreyi ve **Kaldığın yerden** kısayolunu gösterir.
  - **Günlük:** 7 günlük şeritten gün seçilir; o günün videoları ders ve kaynak adı tam yazılı geniş satırlarda, büyük izleme noktalarıyla görünür. Dersler sağda (dar ekranda altta) ilerleme halkasıyla listelenir.
  - **Haftalık:** Yedi gün sütunu; her sütunda gün toplamı, ilerleme çubuğu, “tümünü izlendi” ve gün menüsü vardır. Gün başlığına dokunmak o günü Günlük görünümde açar. Kartlardaki ⋮⋮ ve ⋯ fareyle üzerine gelince görünür. Dar ekranlarda günler alt alta dizilir; dersler takvimin altındadır.
- **Yazdır / PDF** hangi görünümde olunursa olsun haftanın tamamını tek A4 yatay sayfaya basar.
- Sayfa açılırken yalnızca bu haftadan itibarenki satırlar, yarım kalan parçalı videolar ve eski haftalar için sadece izleme toplamına gereken küçük sütunlar okunur; önceki haftalara gidildikçe o hafta ayrıca yüklenir.
- Haftalık görünümde kartlar yalnızca **⋮⋮ tutamağından** sürüklenerek (dokunmatikte kısa basılı tutup), ya da klavyeyle (sol/sağ ok) başka güne taşınır; her iki görünümde ⋯ menüsündeki **Başka güne taşı…** de kullanılabilir; kartın kendisine dokunmak veya sayfayı kaydırmak kartı taşımaz. İlerleme korunur.
- İki günün planı gün menüsündeki **Başka günle değiştir…** ile, hedef gün seçilerek değiştirilir. Video eklemek için günün altındaki **Video ekle** kullanılır (bir ders seçiliyse doğrudan o ders eklenir) (ders seçili değilse pencerede sorulur).
- **Geri al:** Ekleme, taşıma, gün değiştirme, kaydırma, silme, günü temizleme, izleme kaydı ve “Tümünü izlendi say” sonrası ekranın altında 6 sn **Geri al** bildirimi çıkar.
- **İzlenmedi yap:** Kart menüsünden izleme sıfırlanır. Pazartesiye kaydedilmiş parçalı videoda **Tamamlanmayı geri al** videoyu planlandığı güne, son parçası izlenmemiş olarak döndürür (`video_watch_undo.sql` gerekir).
- **Parçalı izleme:** Tek videolu görevler 2, 3 veya 4 parçaya bölünebilir. Kısmi izleme izlenen video sayısına eklenmez. Tamamlanınca Türkiye saatine göre o haftanın pazartesisine sabit 1 video yazılır; bu kayıt taşınamaz/düzenlenemez, yalnızca onayla silinir veya **Tamamlanmayı geri al** ile plana döndürülür.
- **Devam eden videolar:** Yarım kalan parçalı videolar sonraki günlerde Çalışma sayfasında kalan parça ve süreyle görünür; **“… parçayı bitirdim”** düğmesiyle ilerleme oradan da kaydedilir.

- **Hızlı izleme:** Kartın altındaki noktalar videoları (parçalı videoda parçaları) gösterir; bir noktaya dokunmak o kadarını izlendi olarak anında kaydeder, dolu son noktaya tekrar dokunmak bir azaltır. Her işaretlemeden sonra “Geri al” çıkar. Çok videolu görevlerde (haftalıkta 5, günlükte 8'den fazla) nokta yerine çubuk ve **+1** düğmesi vardır. Son parça işaretlenince onay sorulur.
- **Durumlar:** izlenen kart yeşil zeminli, pazartesiye kaydedilen parçalı video kesikli çerçeveli ve “Pzt’ye kaydedildi” rozetli. Gün başlığında “5/7” ilerleme çubuğu ve tek dokunuşla “tümünü izlendi say” düğmesi bulunur.
- **Ayrıntılı pencere** (karta dokununca): başlıkta ders, kaynak ve gün; çok videoda “Kaç video izledin?” (0'dan başlar), tek videoda “İzlemedim / Parça parça / İzledim”. Altta canlı özet (“1/3 video izlendi · 80 dk kaldı”).

### Soru planı
- Günlük ve haftalık soru hedefleri; hedefe **konu/not** yazılabilir, önceki notlar ders bazında önerilir.
- **Haftalık soru hedefleri** (bir güne bağlı olmayan, tüm haftayı kapsayan hedefler) **Planım** sekmesinin en üstünde ayrı kartlarda görünür; Çalışma alanında “Soru görevleri” listesinde “· Haftalık” etiketiyle çıkar. `/questions?week=YYYY-MM-DD` ile istenen hafta açılır.
- Hızlı hedef seçenekleri (10, 15, 20, 30, 45), **Önceki haftayı kopyala** (hedef ve notlar kopyalanır, çözümler kopyalanmaz).
- Hedefler sürüklenerek veya klavyeyle başka güne taşınır; “Kopyala” ile başka güne yeni hedef eklenir.
- Çözüm kaydı oluşan hedefin konusu geçmişi korumak için değiştirilemez. Önceki haftalardan kalan hedefler ayrı grupta tutulur.
- **Soru çözümü ekranı** (Çalışma → Soru çöz): sayacın üstünde konu notu ve hedef çubuğu (“19 / 40 soru · 21 kaldı · bu oturum +7”); altında çözdükçe dokunulan **Doğru / Yanlış** sayacı (− ile geri alınır, sayfa yenilense de kalır). “Bitir ve kaydet” penceresine bu sayılar hazır gelir.
- **Soru giriş penceresi** (Çalışma alanındaki “Kaç soru çözdün?”, Soru planı ve Geçmiş ortak): büyük sayı alanı ve −/+ düğmeleri, hedefe göre hazır sayılar, her zaman görünen renkli Doğru/Yanlış alanları; altta canlı çubuk “Hedef 40 · 10 kaldı · %80 isabet” gösterir. Doğru/yanlış girilince toplam otomatik hesaplanır.

### Denemeler
- Adım adım sonuç girişi (soru türü bazında doğru/yanlış), taslak kaydı, süreli denemeden otomatik geçiş.
- Sonuçlar **sınava göre gruplanır**; her grupta son, ortalama ve en iyi net ile son değişim görünür. Üstteki çiplerle tek sınava filtrelenir.
- **Gelişim ve Değişimler** sekmesinde net grafiği, konu ısı haritası ve son değişimler. Tüm veriler JSON olarak indirilebilir.
- Süreli deneme: 80/180 dk veya özel süre, kronometre, otomatik numaralı ad, sekme kapansa da süre korunur.

### Konular, Aylık plan, Geçmiş, İstatistikler
- **Konular:** Kişisel konu listeleri ve hesap bazında seçilebilen ortak AGS konuları.
- **Aylık plan:** Aylık konu hedefleri; admin kimlerin görebileceğini yönetir (salt okunur paylaşım).
- **Geçmiş:** Süreli ve süresiz çalışmalar ile soru çözümleri tek listede; düzenleme ve silme.
- **İstatistikler:** Günlük/haftalık çalışma, ders dağılımı ve çalışma saatleri.
- **Ayarlar:** Sınav ve soru türleri, Pomodoro süreleri ve hazır sayaçlar, dinlenme günü, AI çalışma raporu dışa aktarma.

### Admin paneli
- Özet kartları (toplam kullanıcı, admin, sıralamada gizli) ve hızlı araçlar: **Haftalık Değerlendirme**, **Haftalık Plan Yükle**, **Aylık Plan**.
- Kullanıcı listesinde ad/e-posta araması ve rol filtresi; **Hesaba Gir** (yeni sekmede impersonate), **Değerlendirme**, görünürlük ve şifre değiştirme.
- Yeni kullanıcı oluşturma (admin oturumu kapanmaz).
- **Haftalık Plan Yükle:** Kişi ve hafta seçilir; video planı ve soru hedefleri tek JSON ile eklenir (biçim: [`docs/weekly-plan.md`](docs/weekly-plan.md), örnek: [`docs/weekly-plan.example.json`](docs/weekly-plan.example.json)). “Kontrol et” her satırı gün gün gösterir; video sayısı ve soru hedefi önizlemede **+ / −** ile değiştirilebilir, satır **çöp kutusuyla** kaldırılır, her güne ve haftalık hedeflere **Ekle** ile yeni satır eklenir (JSON da güncellenir, kayıt bu hâliyle yapılır). Kayıttan sonra **Soru planında gör** o haftayı açar (başka kişi için yeni sekmede, o kişinin hesabıyla). Hata varsa hiçbir şey yazılmaz. **Otomatik öner**, son 28 günün ortalamasından i+1 / i+2 / i+3 (+%10/%20/%30) hafta kurar. **Prompt** sekmesi kişinin bağlamıyla kopyalanabilir.
- **Haftalık Değerlendirme:** Kişinin haftası gün gün (oturumlar, video/soru hedefleri, devredenler), her güne otomatik kaydedilen koç yorumu (yalnızca adminler görür), ders özeti ve kurallara dayalı öneriler. **Boş günler ve ekstralar** kartı hiçbir şey yapılmayan geçmiş günleri ve plan dışı çalışmaları (o gün o derse ait video/soru/plan görevi olmayan oturumlar, başka güne girilen soru çözümleri) listeler; **Sınav ve kaynak bazında süre** kartı haftalık süreyi sınava (ör. YDS) ve kaynağa göre toplar. **Prompt + JSON’u kopyala** ile hafta Claude’a hazırlanır; yanıttaki plan JSON’u Plan Yükle’ye aktarılır.

---

### Animasyonlar
`src/animations.css` içinde toplanır, cihazda “hareketi azalt” açıksa kapanır: sayfa geçişi, kartların sırayla belirmesi, dolan ilerleme çubukları, sayarak gelen sayılar (`CountUp`), buton basma hissi, üzerine gelince kalkan kartlar, tamamlanan görevde “pop”, yumuşak açılan pencereler (arka plan bulanıklaşır), çalışan sayaçta yanıp sönen iki nokta ve giriş ekranı açılışı.

## Kurulum

Gereksinim: **Node.js 24+** (testler `--experimental-strip-types` kullanır).

```bash
git clone https://github.com/suleymanaslim/exam-tracker-react.git
cd exam-tracker-react
npm ci   # package-lock.json'daki sürümleri birebir kurar
cp .env.example .env.local
```

`.env.local` içine Supabase proje adresini ve tarayıcıda kullanılabilen (anon/publishable) anahtarı yazın:

```dotenv
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-publishable-or-anon-key
```

| Komut | Açıklama |
| --- | --- |
| `npm run dev` | Geliştirme sunucusu |
| `npm run build` | Tip kontrolü + üretim derlemesi (`dist/`) |
| `npm run preview` | Derlemeyi yerelde sun |
| `npm run lint` | oxlint |
| `npm test` | Birim ve veritabanı testleri |

> Paket eklerken/güncellerken `npm install <paket>` kullanın ve değişen `package-lock.json`’u da commit edin; böylece herkes ve Cloudflare aynı sürümlerle derler.

> Service role / secret anahtarları **asla** `VITE_` değişkenlerine veya Cloudflare frontend ayarlarına eklenmez.

---

## Veritabanı (Supabase)

Frontend dağıtımı SQL çalıştırmaz. `supabase/migrations/` altındaki dosyalar Supabase **SQL Editor**’de elle, dosyanın tamamı tek seferde çalıştırılır. Dosyalar mevcut veriyi korur ve tekrar çalıştırılabilecek şekilde yazılmıştır (aksi belirtilenler hariç).

Temel tablolar (`exams`, `subjects`, `resources`, `study_sessions`, `weekly_plans`, `plan_items`, `pomodoro_settings`) mevcut Supabase projesinde bulunur; aşağıdaki dosyalar bunların üzerine özellik ekler.

| Dosya | Ne yapar |
| --- | --- |
| `admin_setup.sql` | `profiles` tablosu ve admin rolü |
| `admin_read_access.sql`, `admin_video_plan_write_access.sql` | Adminin öğrenci verisini okuma ve video planı yazma politikaları |
| `sync_profile_display_names.sql` | Eksik görünen adları bir kez onarır |
| `topics.sql` | Konu listeleri |
| `shared_ags_topics_monthly.sql` → `ags_topic_source.sql` → `monthly_plan_sharing.sql` | Ortak AGS konuları, konu kaynağı seçimi, aylık plan paylaşımı (bu sırayla) |
| `exam_results.sql`, `exam_results_draft.sql`, `exam_question_count.sql`, `exam_date.sql`, `exam_templates.sql` | Deneme sonuçları, taslak, soru sayısı, sınav tarihi, hazır sınav şablonları |
| `video_plans.sql` | Video planı tabloları |
| `video_watch_parts.sql` | Parçalı video izleme ve pazartesi tamamlanma kaydı |
| `video_watch_undo.sql` | Pazartesi tamamlanma kaydını geri alma (`undo_video_completion`); `video_watch_parts.sql`’den sonra çalıştırılır |
| `question_plans.sql` | Soru hedefleri, konu/not, hedef taşıma/kopyalama |
| `stopwatch_exact_duration.sql` | Kronometre oturumlarında saniye hassasiyetinde süre |
| `community_visibility.sql` | Dashboard topluluk bölümü görünürlüğü |
| `system_settings.sql` | Sistem geneli ayarlar (ör. kelime programı) |
| `weekly_plan_import.sql` | Haftalık plan JSON içe aktarma (yalnızca admin) |
| `weekly_review.sql` | Haftalık değerlendirme yorumları (yalnızca admin) |
| `remove_adhd.sql` | Kaldırılan DEHB modunun tablolarını siler — **geri alınamaz**, bir kez çalıştırılır |

Veri erişimi Supabase JWT ve RLS politikalarıyla doğrulanır; admin yetkisi `profiles.role = 'admin'` ile belirlenir.

### Admin şifre değiştirme (Edge Function)
Admin panelindeki **Şifre değiştir** için `supabase/functions/admin-change-password` fonksiyonunun Supabase’e ayrıca dağıtılması gerekir. Adımlar: [`supabase/functions/admin-change-password/README.md`](supabase/functions/admin-change-password/README.md).

---

## Testler

```bash
npm test          # birim testleri + PGlite üzerinde migration/RLS testleri (canlı veritabanına bağlanmaz)
npm run lint
```

Tarayıcı testleri üretim derlemesini sahte Supabase yanıtlarıyla çalıştırır; gerçek kullanıcı verisine dokunmaz:

```bash
npx playwright install chromium
VITE_SUPABASE_URL=https://exam-test.supabase.co VITE_SUPABASE_ANON_KEY=fixture npm run build

npm run test:plans             # video planı: günlük/haftalık görünüm, taşıma, parçalı izleme, yazdırma
npm run test:question-notes    # soru planı: not, kopyalama, taşıma
npm run test:pomodoro-presets  # hazır sayaçlar, seçim kalıcılığı, mobil görünüm
npm run test:day-preview       # çalışma kenar çubuğunda gün önizleme
npm run test:weekly-import     # admin haftalık plan yükleme
npm run test:weekly-review     # admin haftalık değerlendirme
npm run test:browser           # sayfa geçişleri ve performans
```

Sistemde kurulu bir Chromium kullanmak için `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` ortam değişkeni verilebilir. `test:browser` için önceki sürümün aynı değişkenlerle üretilmiş `dist` klasörü `PERF_BASELINE_DIST` ile verilirse önce/sonra karşılaştırması da yapılır; süreler canlı ortam garantisi değildir.

---

## Dağıtım

Cloudflare Git entegrasyonu:

- **Kurulum:** Cloudflare `package-lock.json`’u görünce bağımlılıkları kilitli sürümlerle (`npm ci`) kurar.
- **Build komutu:** `npm run build`
- **Çıktı klasörü:** `dist`
- **Build değişkenleri:** `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` hem production hem preview ortamında tanımlanmalı.

`wrangler.jsonc` statik dosyaları ve SPA yönlendirmesini (bilinmeyen yollar `index.html`’e) yapılandırır. Preview dalları üretimden ayrı incelenebilir. Yeni bir özellik veritabanı değişikliği gerektiriyorsa ilgili SQL dosyası **yayından önce** Supabase’de çalıştırılmalıdır.

---

## Proje yapısı

| Dizin | İçerik |
| --- | --- |
| `src/pages` | Sayfalar (ihtiyaç olduğunda yüklenir) |
| `src/components` | Ortak bileşenler; `study/` çalışma alanı, `results/` deneme analizleri |
| `src/lib` | Veri erişimi, sayaç/oturum mantığı, plan ve analiz yardımcıları |
| `supabase/migrations` | Şema, fonksiyon ve RLS SQL dosyaları |
| `supabase/functions` | Edge Function (admin şifre değiştirme) |
| `docs` | Haftalık plan JSON biçimi ve örneği |
| `tests` | Birim, veritabanı (`tests/database`) ve tarayıcı (`tests/browser`) testleri |
| `public` | Logo, favicon, sayaç sesi |

---

## Sık karşılaşılan durumlar

- **Yeni yayından sonra sayfa açılmıyor:** Eski dosyalar bulunamazsa uygulama bir kez otomatik yenilenir, olmazsa başlangıç hata ekranı gösterir. HTML her açılışta yeniden doğrulanır; adı değişen Vite dosyaları uzun süre önbellekte tutulur.
- **“Siteye ulaşılamıyor”, DNS/SSL hataları:** Uygulamadan değil alan adı/Cloudflare tarafındandır; tam adres, hata kodu ve cihaz/ağ bilgisiyle incelenmelidir.
- **Tarayıcı desteği:** Tailwind 4 nedeniyle Safari 16.4+, Chrome 111+, Firefox 128+.
- **Önbellek:** Başarılı okumalar yalnızca açık sekmenin belleğinde kısa süre tutulur; yazma işlemleri, hesap değişimi ve güncelleme olayları önbelleği temizler. Erişim kontrolü yapan RPC yanıtları önbelleğe alınmaz.
