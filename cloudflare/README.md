# EF Etiket • Cloudflare geçiş kılavuzu

Üretim Worker'ı `ef-etiket`, giriş noktası `cloudflare/index.ts`, D1 bağlantısı `DB`, veritabanı `ef-etiket-db`. GitHub main dalı otomatik dağıtım başlatır. Build komutu `npm run build` yalnızca dry-run yapar.

## Otomatik kurulum

1. Mevcut DB bağlantısı ve 64 küçük harfli onaltılık karakterden oluşan EF_VAULT_KEY Secret yeterlidir. İlk istekte Worker eksik tabloları ve indeksleri D1 içinde otomatik oluşturur. Manuel migration gerekmiyor. Şema 0000–0004 SQL dosyalarından alınır. Mevcut tablolar silinmez.
2. EF_AUTH_KEY yoksa ayrı giriş anahtarı EF_VAULT_KEY kullanılarak HMAC ile türetilir. İlk kayıttan sonra anahtarları değiştirmeyin ve sonradan EF_AUTH_KEY eklemeyin. Aksi halde şifreler ve şifreli tarayıcı önbelleği açılamaz. Anahtarları yalnızca Cloudflare Secrets veya yerel .dev.vars içinde saklayın.
3. Workers & Pages → ef-etiket → Deployments bölümünden sürümü kontrol edin. Eski hesap yoksa doğrudan Kayıt ol ile başlayın. Kurtarma kodunu parola kasasına kaydedin. Eski hesap bulunan kurulumlarda aşağıdaki isteğe bağlı adımı uygulayın.

## Yalnızca eski hesapları olan kurulumlar

D1 Console içinde SELECT owner FROM ef_members WHERE scope IS NOT NULL; sorgusuyla eski kimlikleri listeleyin. Sahibinin kimliğini doğrulamadan hesap bağlamayın.
Eski hesaplar için istenen kullanıcı adlarını genel kayıt açılmadan önce ayırın. Her doğrulanmış kişi için aşağıdaki aracı yerelde çalıştırın. Yer tutucuları değiştirin. Bu kişi için yeni boş hesap açmayın.

   ```powershell
   node scripts/claim-account.cjs access:ESKI_KIMLIK kullanici_adi
   ```

   Aracın yazdığı yalnızca INSERT ile başlayan ve RETURNING username; ile biten SQL kısmını D1 Console'da çalıştırın. Kodun kendisini konsola yapıştırmayın. Sorgu doğru kullanıcı adını döndürürse kodu doğrulanmış kişiye özel bir kanaldan iletin. Kod SQL çalıştırıldıktan sonra 30 dakika geçerli. Süre dolarsa aynı owner ve kullanıcı adıyla yeniden üretebilirsiniz. Etkin hesabın şifresi bu araçla değiştirilemez. Ad çakışıyorsa farklı bir ad seçin. Var olan hesabı veya kayıtlarını başka kişiye bağlamayın.

## Yayın ve doğrulama

Workers & Pages → ef-etiket → Deployments bölümünde doğru commit'in aktif olduğunu doğrulayın. Erişim koruması hâlâ açıkken uygulamayı açın. Eski kullanıcı **Şifremi unuttum** üzerinden ayrılan adı, geçiş kodunu ve yeni şifresini girer. Ekranda çıkan yeni kurtarma kodunu saklayıp giriş yapar. Eski owner ve scope aynı kalır. İkas bağlantısı ve barkod geçmişini doğrulayın. Tarayıcı ayarları yalnızca aynı adres, profil ve cihazda korunur. Etiket basmadan ve yeni kod üretmeden önce geçmiş sayıları kontrol edin.
1. Yeni kayıt, giriş, çıkış ve şifre sıfırlamayı ayrı bir test hesabıyla deneyin. Ardından Settings → Domains & Routes altında yalnızca bu Worker'ın üretim adresindeki Access korumasını kapatın. Zero Trust → Access → Applications altında ayrı bir uygulama varsa yalnızca ilgili alan adını koruyan kuralı kaldırın. Ortak kuralları veya diğer uygulamaları silmeyin. Gizli pencerede doğrudan EF giriş ekranı açıldığını doğrulayın.
2. Variables and Secrets altında eski Access audience ve davet kodu değişkenlerini kaldırıp kaydedin. DB, ASSETS ve mevcut anahtarları koruyun. Metrics ve Logs altında CPU süresi, kota, 429 ve 5xx yanıtlarını izleyin. İstek gövdelerini kaydetmeyin. Herkese açık kayıtta ortak barkod havuzunu tüm kayıtlı kullanıcılar kullanabilir.

## Oturum ve güvenlik

- Tarayıcı, kullanıcı adına bağlı PBKDF2-HMAC-SHA256 ile 600.000 tur uygular. Ortaya çıkan değer parola kadar hassastır. Worker ayrı bir gizli anahtarla HMAC ve her şifreye özel 32 rastgele bayt tuzla 10.000 ek PBKDF2 turu uygular. Ağır işlem tarayıcıda kalır. Üretim CPU süresi ve ücretsiz plan kotaları gerçek yükte kontrol edilmelidir.
- Normal oturum en çok 12 saat sürer. Beni hatırla 30 gün kalıcı oturum verir. Her giriş yeni bir rastgele HttpOnly, Secure, SameSite=Lax çerez oluşturur. D1'de oturum ve kurtarma kodlarının yalnızca özetleri tutulur. Çıkış o oturumu siler. Şifre değişikliği tüm eski oturumları geçersiz kılar ve yeni kurtarma kodu üretir. Şifre ve kod birlikte kaybedilirse otomatik kurtarma yoktur.
- İkas kasası eski sahibine bağlı kaldığından veriler yeniden şifrelenmez. Hesap bazlı IndexedDB içeriği ilk başarılı açılışta AES-GCM ile şifrelenir. Kullanılmamış eski tarayıcı profillerinde önceki önbellek ilk açılışa kadar eski biçimdedir.
- Sorunda önce Access korumasını yeniden açın ve yazma işlemlerini durdurun. Eski sürüme dönmeden önce eski erişim ve davet ayarlarını geri getirin. Yeni tabloları silmeyin. Veritabanını geriye almak sonradan üretilen barkodları kaybettirebilir. issued_codes ve ef_pairs birlikte korunmalı, geçmiş uzlaştırılmadan yeni numara üretilmemelidir.
