# EF Etiket • bağımsız Cloudflare Worker

Node 22.13+ ile npm ci, npm run build ve npx wrangler deploy kullanılır. Giriş noktası cloudflare/index.ts. Üretim adresi ef-etiket.okucukosman.workers.dev. Önizleme adresleri kapalıdır.

1. DB bağlamasının D1 kimliğini kontrol edin. Boş veritabanında drizzle dizinindeki SQL dosyalarını numara sırasıyla bir kez uygulayın. Mevcut dört tablo kuruluysa ilk geçişleri tekrar çalıştırmayın.
2. Worker'ın workers.dev adresinde Cloudflare Access'i açın. Yalnızca izin verilen e-postalar için Allow kuralı tanımlayın. Takım adresi orhann.cloudflareaccess.com olmalıdır.
3. Worker Settings → Variables and Secrets bölümüne ACCESS_AUD (Access uygulamasının Application Audience etiketi), EF_INVITE (gizli davet kodu) ve EF_VAULT_KEY (gizli, 32 rastgele baytın küçük harfle 64 karakterlik hex gösterimi) ekleyin. Son iki değer Secret türünde olmalıdır. Anahtar için yerel terminalde node -e "console.log(require('crypto').randomBytes(32).toString('hex'))" kullanılabilir. Anahtarı değiştirmek kayıtlı İkas bağlantılarını okunamaz hale getirir.
4. Access ayarları tamamlanana kadar 503 beklenir. Kontrol için node tests/cloudflare.cjs ve node tests/transfer.cjs çalıştırın.
5. İlk girişten sonra İkas bağlantısını yeniden tanımlayın. Eski Sites hesap kimlikleri ve Access kullanıcı kimlikleri farklıdır. Eski verilerin sahibiyle yeni hesap eşleştirilmeden kayıt aktarmayın. Eski barkod ve SKU havuzunu yeni D1'e taşıyıp kontrol etmeden yeni numara üretmeyin. İki sistemde aynı anda numara üretmeyin.

Eski Sites sürümü GitHub geçmişinde korunur. Bu Worker, tarayıcının bildirdiği kullanıcı kimliğine güvenmez. Doğrulanmış Access JWT içindeki sub alanını kullanır.
