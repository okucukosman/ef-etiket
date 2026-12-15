# EF Raf Etiketleri

Üretim ortamı Cloudflare Workers ve D1 üzerinde çalışır. Kullanıcı adı ve şifreyle kayıt açıktır. İlk kayıt ve her şifre yenilemesinde gösterilen tek kullanımlık kurtarma kodunu saklayın.

[Otomatik kurulum ve isteğe bağlı eski hesap geçişi](cloudflare/README.md). Eski kullanıcılar yönetici tarafından ayrılan kullanıcı adı ve geçiş koduyla Şifremi unuttum ekranından mevcut hesaplarını etkinleştirir.

Node 22.13+ ve npm ci ile kurun. Yerel Worker için npm run dev:cf kullanın. DB şeması otomatik kurulur. EF_VAULT_KEY yalnızca yerel .dev.vars veya Cloudflare Secrets içinde tutulmalıdır. EF_AUTH_KEY varsayılan olarak otomatik türetilir.

Kontroller için node tests/cloudflare.cjs, node tests/auth-client.cjs, node tests/filter.cjs, node tests/transfer.cjs ve npm run build çalıştırın.

## Ürün ve barkod işlemleri

- Ürün önbelleği ve elle düzeltilen paket adetleri tarayıcıda tutulur. Kalıcı veriler D1 içindedir. Kaynak kodu arşivi canlı veritabanını içermez.
- Tüm hesaplarda benzersizlik ortak, geçmiş ve İkas bağlantısı hesap bazlıdır. Excel her hesabın kendi geçmişini verir. Geri yüklemede tekrar numara verilmemesi için issued_codes ve ef_pairs tabloları birlikte korunmalıdır.
- İlk kullanımda İkas ile eşitleyin. Listeden ürünleri seçip Barkod Üret düğmesine basın. Yalnızca barkodsuz İkas varyantları için kod ayrılır. Vazgeçseniz de ayrılan kodlar saklanır. Önceden üretilmiş bir barkodu kullanmak için tek bir barkodsuz varyant seçip Barkod merkezi üzerinden geçmiş kaydını eşleştirin. Onay verilince ürün yazma izniyle İkas v2 güncellemesi yapılır. Önce tek üründe kontrol edin.
- Liste ve seçim için node tests/filter.cjs, aktarım için node tests/transfer.cjs komutunu kullanın. Geçici veritabanı ve sahte İkas uç noktası kullanılır.
