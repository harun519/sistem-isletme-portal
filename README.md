# SİSTEM İŞLETME PORTALI (Next.js + Neon PostgreSQL)

12+ eşzamanlı kullanıcı ve 20 modüle ölçeklenebilir operasyon takip portalı.

## Kurulum ve Canlı Yayın (Vercel + Neon)

1. Bu klasörü yeni bir **GitHub** deposuna yükleyin.
2. **Vercel** hesabınızdan `Add New -> Project` diyerek bu GitHub deposunu seçin.
3. **Environment Variables** bölümüne şu değişkeni ekleyin:
   - **Key:** `DATABASE_URL`
   - **Value:** Neon panelinizdeki yeşil **Connect** butonundan kopyaladığınız `postgresql://...` bağlantı adresi.
4. **Deploy** butonuna tıklayın.

## Yerelde Çalıştırmak İçin
```bash
npm install
cp .env.example .env.local
# .env.local içine DATABASE_URL bilginizi yazın
npm run dev
```
