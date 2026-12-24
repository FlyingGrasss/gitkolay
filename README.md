# GitKolay

GitKolay, GitHub'daki programları teknik bilgi gerektirmeden bulup indirmek isteyenler için sade bir web arayüzüdür. Hesap, token veya kurulum gerekmez.

## Özellikler

- **Arama:** Program adı yazın veya GitHub bağlantısını yapıştırın.
- **Tek tıkla indirme:** Cihaza uygun dosya (Windows, Mac, Linux, Android) otomatik önerilir.
- **Diğer sürümler:** Son 15 sürüm ve diğer cihazların dosyaları listelenir.
- **Proje hakkında:** Projenin README açıklaması sayfanın altında gösterilir.

GitKolay yalnızca görüntüleme ve indirme içindir. Commit, dal (branch), issue, dosya düzenleme ve depo oluşturma bilerek yoktur.

## Nasıl çalışır?

Uygulama tamamen tarayıcıda çalışır; sunucu veya veritabanı yoktur. İstekler doğrudan `api.github.com` adresine gider.

GitHub, hesapsız isteklere IP adresi başına sınır koyar: saatte 60 istek ve dakikada 10 arama. Bir proje sayfası 4 istek kullanır; yanıtlar 5 dakika bellekte tutulur.

## Geliştirme

Node.js 22.18 veya üzeri ve pnpm gerekir.

```bash
pnpm install
pnpm dev         # http://localhost:3000
pnpm test        # Bağlantı okuma ve dosya seçme testleri
pnpm typecheck
pnpm lint
pnpm build       # Statik üretim (out/ klasörü)
```

Tarayıcı testi, çalışan bir sunucu ister:

```bash
pnpm dev --port 3103
node scripts/e2e-public.mjs
```

## Yayınlama

`main` dalına gönderilen her değişiklik Vercel'de otomatik yayınlanır. Proje statik dışa aktarım (`output: "export"`) kullanır.
