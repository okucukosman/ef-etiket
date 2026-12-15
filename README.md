# EF Raf Etiketleri

Vinext, Cloudflare Workers ve D1 ile çalışan etiket uygulaması. Oturum kimliği ChatGPT Sites tarafından doğrulanır. Bağımsız sunucuya taşımadan önce kullanıcı kimliğini doğrulayan katmanı değiştirin. İstemciden gelen kimlik başlıklarına doğrudan güvenmeyin.

## Kurulum ve kayıtlar

- Node bağımlılıklarını npm ci ile kurun. Sites ortamında DB bağlamasını ve drizzle dizinindeki sıralı geçişleri kullanın.
- EF_INVITE davet kodu ve EF_VAULT_KEY 32 baytlık rastgele anahtarın 64 haneli onaltılık gösterimidir. Sunucu gizli değişkenlerinde saklanır. Anahtar değişirse eski bağlantılar yeniden girilmelidir.
- Ürün önbelleği ve elle düzeltilen paket adetleri tarayıcıda tutulur. Kalıcı veriler D1 içindedir. Kaynak kodu arşivi canlı veritabanını içermez.
- Tüm hesaplarda benzersizlik ortak, geçmiş ve İkas bağlantısı hesap bazlıdır. Excel her hesabın kendi geçmişini verir. Geri yüklemede tekrar numara verilmemesi için issued_codes ve ef_pairs tabloları birlikte korunmalıdır.
- İlk kullanımda İkas ile eşitleyin. Listeden ürünleri seçip Barkod Üret düğmesine basın. Yalnızca barkodsuz İkas varyantları için kod ayrılır. Vazgeçseniz de ayrılan kodlar saklanır. Önceden üretilmiş bir barkodu kullanmak için tek bir barkodsuz varyant seçip Barkod merkezi üzerinden geçmiş kaydını eşleştirin. Onay verilince ürün yazma izniyle İkas v2 güncellemesi yapılır. Önce tek üründe kontrol edin.
- Liste ve seçim için node tests/filter.cjs, aktarım için node tests/transfer.cjs komutunu kullanın. Geçici veritabanı ve sahte İkas uç noktası kullanılır.
