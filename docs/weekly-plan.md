# Haftalık plan JSON biçimi

Admin hesabında **Plan Yükle** sayfası bu biçimi kabul eder. Tam örnek: [`weekly-plan.example.json`](./weekly-plan.example.json).

```jsonc
{
  "format": "examtracker.weekly-plan",   // zorunlu değil; yazılırsa bu değer olmalı
  "version": 1,
  "week_start": "2026-12-07",            // haftanın pazartesisi (başka gün yazılırsa o haftanın pazartesisine çekilir)
  "level": "i+1",                        // bilgi amaçlı: i+1 | i+2 | i+3
  "daily_minutes": 270,                  // bilgi amaçlı
  "study_days": 6,
  "notes": "Kısa gerekçe",

  "resources": [                         // isteğe bağlı: yeni kaynak tanımla veya mevcut kaynağı güncelle
    { "subject": "Tarih", "exam": "AGS", "name": "Yeni Test Kitabı", "type": "soru_bankasi",
      "total_questions": 1200, "already_solved": 0, "order": 2, "status": "active" },
    { "subject": "Tarih", "name": "Yeni Video Seti", "type": "video_ders", "total_videos": 45, "avg_video_minutes": 28 }
  ],
  "videos": [
    { "date": "2026-12-07", "subject": "Tarih", "exam": "AGS", "resource": "MEB AGS Tarih Video Ders Notları", "count": 3 }
  ],
  "questions": [
    { "date": "2026-12-08", "subject": "Tarih", "target": 40, "source": "MEB AGS Tarih Soru Bankası Çözümlü", "topic": "Kuruluş dönemi" },
    { "period": "week", "subject": "Sözel Yetenek", "target": 150, "topic": "Paragraf" }
  ]
}
```

## Kurallar

| Alan | Açıklama |
| --- | --- |
| `subject` | Kişinin ders adıyla eşleşir; büyük/küçük harf, Türkçe İ/ı ve fazla boşluk önemsenmez. |
| `exam` | Aynı ders adı birden fazla sınavda varsa (ör. YDS ve AGS'de "Tarih") zorunlu. `MEB-AGS` ile `AGS` eşittir. |
| `videos[].resource` | Video kaynağının adı. Dersin tek video kaynağı varsa yazmasanız da olur. Bilinmeyen video kaynağı hata verir; önce `resources` içinde `type: "video_ders"` ile tanımlayın. |
| `videos[].count` | 1–50 video. |
| `questions[].period` | `day` (varsayılan) veya `week`. Haftalık hedef pazartesiye yazılır. |
| `questions[].source` | Soru kaynağı. Yoksa yeni `soru_bankasi` olarak eklenir (toplam soru bilinmez, uyarı verilir). |
| `questions[].topic` | Soru hedefinin konusu/notu (en fazla 300 karakter). Aynı ders + gün + konu iki kez yazılamaz. |
| Tarihler | Hepsi `week_start` ile başlayan 7 gün içinde olmalı. |

## Yükleme

1. **Kontrol et** sunucuda doğrular, hiçbir şey yazmaz; her satırın nasıl eşleştiğini ve hataları gösterir.
2. **Mevcut planın yanına ekle**: yalnızca ekler.
3. **Haftayı bu planla değiştir**: o haftadaki hiç izlenmemiş videoları siler, çözüm kaydı olmayan soru hedeflerini arşivler; izlenen videolar ve çözülen sorular korunur.
4. Hata varsa işlem tümüyle geri alınır. Her yükleme JSON'u ile birlikte **Yüklenen planlar** listesinde saklanır.

## Soru kaynaklarının değişmesi

Kaynaklar mevcut `resources` tablosunda tutulur (`total_questions`, `questions_already_solved`, `question_status`, `question_order`). Bir soru hedefi bir kaynağa bağlıysa, çözülen sorular o kaynağın kalanından düşer. Otomatik öneri ve prompt, her derste `order` sırasıyla **aktif** kaynakları kullanır; bir kitap biterse kalan soruyu sıradaki kaynağa yazar. Kitap bittiğinde sayfadaki **Soru kaynakları** bölümünden "Bitti olarak işaretle" deyin ya da JSON'da `"status": "finished"` gönderin.

## i+1 / i+2 / i+3

Taban: son 28 günde **çalışılan günlerin** ortalama süresi (3 günden az kayıt varsa 2 saat). Seviyeler tabanın %10 / %20 / %30 üstüdür ve 15 dakikaya yuvarlanır. Geçen haftanın planı %60'ın altında tamamlandıysa artışlar yarıya iner.
