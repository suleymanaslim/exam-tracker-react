# StudyTracker

Sınav hazırlığını tek çalışma alanında yönetmek için geliştirilen web uygulaması. Çalışma sürelerini, denemeleri, soru hedeflerini, konuları ve video planlarını takip eder.

## Özellikler

- **Çalışma alanı:** Pomodoro, kronometre, kesintisiz odak ve soru çözümü oturumları; sekme yenilendiğinde oturum kurtarma. Ayarlar → Pomodoro’dan ad, odak (1–180 dk) ve mola (0–60 dk) ile en fazla 20 hazır sayaç eklenebilir, düzenlenebilir ve silinebilir. Çalışma ekranından seçilen sayaç değiştirene kadar hesapta korunur; dashboard da bu seçimi kullanır. Aktif veya duraklatılmış oturumun süresi etkilenmez. Hazır sayaç tercihleri yalnızca ilgili kullanıcının hesap metaverisinde tutulur; ek SQL gerekmez.
- **Deneme çözümü:** 80/180 dakika ve özel süre seçenekleri, kronometre, otomatik numaralı adlar, sekme kapandıktan sonra süreyi geri yükleme ve sonuç girişine geçiş.
- **Planlama:** Haftalık çalışma planı, günlük ve haftalık soru hedefleri, video ders takvimi ve aylık konu hedefleri.
- **Gelişim takibi:** Süreli ve süresiz soru çözümlerini birlikte gösteren çalışma geçmişi, ders dağılımı, deneme sonuçları, net değişimleri ve soru istatistikleri.
- **Konu yönetimi:** Kişisel listeler ve hesap bazında seçilen ortak AGS konuları.
- **Yönetim:** Kullanıcı yönetimi, izinlerle kontrol edilen aylık plan paylaşımı ve topluluk görünürlüğü.
- **Haftalık plan yükleme (yalnızca admin):** Menüdeki **Plan Yükle** (veya Admin Paneli → Haftalık Plan Yükle) sayfasında kişi ve hafta seçilir. Video planı ve soru hedefleri tek bir JSON ile eklenir (biçim ve örnek: `docs/weekly-plan.example.json`, `docs/weekly-plan.md`). “Kontrol et” JSON'dan alınan her satırı gün gün ve eşleştiği ders/kaynakla gösterir; hata varsa hiçbir şey yazılmaz. **Hangi dersten ne kaldı** tablosu kalan video/soru sayısını ve plan uygulanınca kalacak miktarı gösterir. JSON verilmezse **Otomatik öner**, son 28 günde çalışılan günlerin ortalama süresinden **i+1 / i+2 / i+3** (+%10/%20/%30) günlük sabit süreli bir hafta kurar; geçen hafta %60'ın altında tamamlandıysa artış yarıya iner. Video izlenen dersten ertesi gün soru gelir; soru kaynakları (soru bankası, test kitabı, deneme) sırayla kullanılır, biten kaynaktan sıradaki aktif kaynağa geçilir. **Prompt** sekmesindeki şablon sitede saklanır ve “Bağlamla kopyala” ile kişinin kalanlarını, ortalamasını ve geçen haftasını içerecek şekilde kopyalanır. Kurulum: Supabase SQL Editor'de `supabase/migrations/weekly_plan_import.sql` dosyasını bir kez çalıştırın.
- **Haftalık Değerlendirme (yalnızca admin):** Admin Paneli → Haftalık Değerlendirme (veya kişi satırındaki düğme). Seçilen kişinin haftası gün gün görünür: çalışma oturumları, video ve soru hedeflerinin tamamlanıp tamamlanmadığı, başka günün hedefine girilen çözümler. Her güne koç yorumu yazılır ve otomatik kaydedilir (yalnızca adminler görür). Ders bazında özet, devredenler ve kurallara dayalı gelecek hafta önerileri yan panelde. **Prompt + JSON'u kopyala** bütün haftayı yorumlarla birlikte Claude'a hazırlar; kişinin özel plan PDF'iyle gönderilir. Claude'un yanıtı yapıştırılınca içindeki plan JSON'u bulunur ve Haftalık Plan Yükle'de kontrol için açılır. Kurulum: `supabase/migrations/weekly_review.sql`.
- **Parçalı video izleme:** Tek videolu görevlerde 2, 3 veya 4 parçalı ilerleme; solda devam listesi ve tamamlanınca izlenen haftanın pazartesisine sabit 1 video kaydı. Yarım kalan parçalı videolar sonraki günlerde Çalışma sayfasında **Devam eden videolar** grubunda kalan parça ve süreyle görünür; “… parçayı bitirdim” düğmesiyle ilerleme doğrudan kaydedilir (ek SQL gerekmez).
- **Denemeler sınava göre:** Tamamlanan denemeler sınav başlıkları altında gruplanır; her grupta son/ortalama/en iyi net ve son değişim görünür, üstteki çiplerle tek sınava filtrelenebilir.
- **Dışa aktarma:** Çalışma raporları ve yazdırılabilir video planları.

## Teknolojiler

React 19, TypeScript, Vite 8, Tailwind CSS 4, Zustand, Supabase ve Recharts. Cloudflare üzerinde statik dosyalar ve SPA yönlendirmesiyle çalışır.

## Geliştirme

Node.js 24 veya daha yeni bir sürüm kullanın.

```bash
git clone https://github.com/suleymanaslim/exam-tracker-react.git
cd exam-tracker-react
npm install
cp .env.example .env.local
```

`.env.local` dosyasına Supabase projenizin adresini ve tarayıcıda kullanılabilen anahtarını ekleyin:

```dotenv
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-publishable-or-anon-key
```

```bash
npm run dev
npm test
npm run lint
npm run build
```

## Tarayıcı regresyon ve performans testi

Test, gerçek kullanıcı verisi yerine sahte Supabase yanıtları kullanır. Sayfa geçişlerini, grafiklerin gerektiğinde yüklenmesini ve profil sorgusunun normal sayfaları bekletmemesini denetler.

```bash
npx playwright install chromium
VITE_SUPABASE_URL=https://exam-test.supabase.co VITE_SUPABASE_ANON_KEY=fixture npm run build
npm run test:browser
npm run test:plans
npm run test:question-notes
```

Önceki sürümün aynı değişkenlerle üretilmiş `dist` klasörünü `PERF_BASELINE_DIST` ortam değişkeniyle verirseniz aynı gecikmeler altında önce/sonra karşılaştırması da yapılır. Bu testteki süreler canlı ağın veya Supabase sunucusunun performans garantisi değildir.

## Dağıtım

Cloudflare Git entegrasyonunda build komutu `npm run build`, çıktı klasörü `dist` olarak kullanılır. İki `VITE_SUPABASE_*` değişkeni hem production hem preview ortamının **build değişkenlerinde** tanımlanmalıdır. `wrangler.jsonc`, Workers üzerinde statik dosyaları ve SPA yönlendirmesini yapılandırır. Preview dalları üretimden ayrı incelenebilir.

## Veri ve yetkiler

`supabase/migrations/` altındaki SQL dosyaları ilgili özelliklerin şemasını, fonksiyonlarını ve RLS politikalarını içerir. Frontend dağıtımı bu SQL dosyalarını veritabanında otomatik çalıştırmaz. Yönetici parola işleminin kurulum ayrıntıları `supabase/functions/admin-change-password/README.md` içindedir.

Arayüz, mevcut oturum bilgisini kullanarak tekrar eden kimlik isteklerini azaltır; veri erişimini Supabase JWT ve RLS politikaları doğrular. Başarılı veri okumaları yalnızca açık sekmenin belleğinde kısa süre tutulur. Yazma işlemleri, hesap değişimi ve ilgili güncelleme olayları önbelleği temizler. Erişim kontrolü yapan RPC yanıtları kalıcı olarak önbelleğe alınmaz.

## Parçalı video için veritabanı güncellemesi

Bu branch'i canlıya almadan önce Supabase SQL Editor'de `supabase/migrations/video_watch_parts.sql` dosyasının tamamını çalıştırın. Mevcut planlar ve izlenme sayıları korunur. Cloudflare dağıtımı SQL dosyasını kendiliğinden çalıştırmaz.

Kısmi izleme hesapta saklanır; 1/2, 1/3 veya 1/4 izleme, izlenmiş video sayısına eklenmez. Tamamlandığında Türkiye saatine göre o haftanın pazartesisine 1 video yazılır ve önceki plan tarihi ayrıca korunur. Bu kayıt taşınamaz, düzenlenemez veya sıfırlanamaz; yalnızca uyarı onaylandıktan sonra silinir. Çok videolu görevler mevcut adet takibini kullanır.

`npm test`, migration'ı geçici PostgreSQL ortamında (PGlite) çalıştırarak hesap izinlerini, tekrar denemeleri, pazartesi kaydını ve değişiklik kilidini de doğrular; canlı veritabanına bağlanmaz.

## Cihazlarda açılma sorunu

Yeni yayın sonrası eski sayfa dosyalarının yüklenememesi için bir kez otomatik yenileme ve başlangıçta hata görünümü bulunur. HTML yeniden doğrulanır, içerik adı değişen Vite dosyaları uzun süre saklanır. Bu düzenlemeler tarayıcının DNS/SSL veya “siteye ulaşılamıyor” hatasını çözmez; o durumda kullanılan tam adres, hata kodu ve cihaz/ağ bilgisiyle Cloudflare alan adı erişimi incelenmelidir. Arayüzün kullandığı Tailwind 4 için Safari 16.4+, Chrome 111+ ve Firefox 128+ gerekir.

## Proje yapısı

| Dizin | İçerik |
| --- | --- |
| `src/pages` | İhtiyaç olduğunda yüklenen sayfalar |
| `src/components` | Ortak arayüz bileşenleri |
| `src/lib` | Veri erişimi, oturumlar, sayaçlar ve analizler |
| `supabase` | Veritabanı geçişleri ve Edge Function |
| `tests` | Hesap izolasyonu, veri doğruluğu, sayaç ve önbellek testleri |
| `public` | Kullanılan logo, favicon ve sayaç sesi |

### Soru planında konu / not

Bu özellik için `supabase/migrations/question_plans.sql` dosyasının **tamamını** Supabase SQL Editor’de çalıştırın. Güncelleme mevcut tablo ve kayıtları silmez; konu/not alanını ekler, farklı konuların ayrı hedeflerde tutulmasını sağlar ve kayıt fonksiyonlarını günceller. Aynı dosya tekrar çalıştırılabilir. Frontend dağıtımı SQL’i otomatik uygulamaz.

Hedef eklerken ve haftayı planlarken konu/not yazılabilir. Konu belirtilen hedefin manuel veya süreli çözümü yalnızca seçili hedefe kaydolur; konu bilgisi çözüm geçmişinde görünür ve sayaç kurtarmada korunur. Çözüm kaydı oluşan hedefin konu başlığı geçmişi korumak için değiştirilemez; başka konuya yeni hedef eklenir. Konu belirtilmeyen eski hedefler ve çözüm notları korunur.

Hedef eklerken önceki plan ve çözüm notları ders bazında önerilir; yazdıkça eşleşen başlıklar filtrelenir. Hızlı hedef seçenekleri 10, 15, 20, 30 ve 45 sorudur. “Önceki haftayı kopyala” seçili haftanın bir önceki haftasındaki hedefleri ve konu/notları aynı günlere ekler; mevcut hedefler değiştirilmez, çözüm kayıtları ve süreler kopyalanmaz. Bu kopyalama işlevi için güncel `question_plans.sql` dosyası uygulanmalıdır.

Video planında tek kartı fareyle tutup başka bir günün üzerine bırakarak taşıyabilirsiniz. Dokunmatik cihazda kartın tutma simgesini kullanın; telefon görünümünde üstteki gün düğmelerine bırakabilirsiniz. Tutma simgesi odaktayken sol/sağ oklar da kartı komşu güne taşır. İzleme ilerlemesi korunur; pazartesiye sabit tamamlanmış kayıtlar taşınmaz. Bu işlem için ek SQL güncellemesi gerekmez.

Soru planında günlük hedefler karttan sürüklenerek ya da tutamaç odaktayken sol/sağ oklarla başka güne taşınabilir. Karttaki “Kopyala” simgesinden sonra gün düğmesine, başlığına veya boş alanına tıklamak o güne yeni hedef ekler; kaynak hedef ve geçmişi korunur, çözüm sayıları kopyalanmaz. Mevcut aynı ders/konu hedefi değiştirilmez. Yeni `transfer_question_target` işlevi için güncel `supabase/migrations/question_plans.sql` dosyasının tamamı Supabase SQL Editor’de uygulanmalıdır.

Hazır sayaçların gerçek tarayıcı kontrolü (üretim derlemesi, test Supabase URL/anahtarı): `npm run test:pomodoro-presets`. Bu test yalnızca yerel sahte hesapla ekleme/düzenleme/silme, hata sonrası yeniden deneme, yeniden girişte seçimin korunması, hesap ayrımı, oturum sürelerinin korunması ve mobil/tablet görünümünü denetler.
