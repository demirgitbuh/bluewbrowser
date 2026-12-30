# Durum

Temel: Firefox 162.0.2 (`FIREFOX_162_0_2_RELEASE`). Son güncelleme: 2026-12-31.

## Aşamalar

| Aşama | Durum |
|---|---|
| 1. Temel | Bitti |
| 2. CI kanıtı | Sürüyor |
| 3. Marka ve logo | Sürüyor |
| 4. Gizlilik ve ilk açılış | Sürüyor |
| 5. Tasarım ve sekmeler | Başlamadı |
| 6. Yerleşik araçlar, içe aktarma, yedek | Başlamadı |
| 7. Geliştirici panelleri | Başlamadı |
| 8. Performans | Başlamadı |
| 9. Paketleme, güncelleme, diller | Başlamadı |
| 10. 0.1 sürümü | Başlamadı |

## Bitenler
- Fork açıldı, `pacbweb` dalı 162.0.2 etiketinden oluşturuldu.
- Mozilla iş akışları kaldırıldı, derleme iş akışı eklendi.

- Yerel artifact build çalışıyor; `./mach run --headless` açılıyor.
- Logo, simgeler, ad metinleri ve `browser/branding/pacbweb/` eklendi. Pencere başlığı "PacBWeb".
- User-Agent `Firefox/162.0`, Fission açık (artifact build'de ölçüldü).
- `scripts/update-upstream.sh` eklendi. Birleştirme, çakışma ve reddetme yolları deneme reposunda sınandı.
- 4. aşama: üç gizlilik profili, ilk açılış sihirbazı, tema ve vurgu rengi, "Site bozuldu mu?" düğmesi, siteye özel WebGL izni, imzalı uBlock Origin 1.78.2, hesap/AI/VPN/tanıtım arayüzünün kaldırılması, yalnızca yerelde kalan çökme raporları (`about:crashes`), ilk parola kaydında ana parola önerisi.
- Ağ testi (`scripts/nettest/nettest.py`): Dengeli profil 10 dakika boşta geçti. Sihirbaz bitmeden hiçbir istek çıkmadığı uBlock eklenmeden önce ölçüldü, yeniden ölçülecek.

## Sürenler
- Ağ testinin Sıkı ve En yüksek profil ölçümleri.
- Linux ve Windows için ilk tam CI derlemesi (değiştirilmemiş Firefox, `4f4a2f2`).
- Marka kalıntılarının temizliği. Bilinenler: `browser/app/desktop-launcher` (Firefox indirir), `CustomIconManager` simgeleri (Firefox logoları), NSIS kaldırıcısının telemetri gönderimi ve Mozilla adresleri, çökme raporu ve güncelleme adresleri.

## Bilinen sorunlar ve notlar
- Geliştirme makinesinde `sudo` parola istiyor. Sistem paketi kurulamadı; `gh`, pacman paketinden kullanıcı klasörüne açıldı.
- `release` dalında 162.0.3 hazırlanıyordu ama etiketi yoktu. Etiketlenince birleştirilecek.

- Geliştirme klonunda dosya içerikleri gerektikçe iner (`blob:none`). Tek parça tam klon 2 GB'ta koptuğu için geçmiş parça parça indiriliyor.
- Artifact build'de uygulama kimliği Mozilla'nın ikilisinden gelir. Ayrı profil klasörü (`~/.config/demirarch/pacbweb`) ancak CI derlemesiyle doğrulanabilir.
- 30-31 Aralık 2026'da GitHub Actions arızası yüzünden ilk derleme saatlerce kuyrukta kaldı.
- Push sunucusuna yalnızca bir site push aboneliği aldığında bağlanılır (`pacbweb.push.onDemand`).
- OpenH264 kapalı, çünkü Cisco sunucusundan iner ve izin listesinde değil. Yalnızca H.264 kullanan görüntülü görüşme siteleri bundan etkilenebilir.
- Google Safe Browsing kapalı; zararlı siteleri uBlock listeleri engeller. Ayarlarda yazıyor.
- HTTPS-Only yalnızca otomatik test profilinde kapalı, tarayıcıda açık.
- Bilerek bozulan Mozilla testleri `docs/UPSTREAM_TESTS.md` içinde.

## Denenmeyenler
- C++/Rust değişiklikleri (WebGL izninin uygulanması, çökme penceresi): artifact build bunları içermez, CI derlemesi bekleniyor.
- WebGL izni başka siteden gelen çerçevelerde (iframe) çerçevenin kendi adresine bakıyor; davranışı ölçülmedi.
- En yüksek profilde kapanışta silme.
- Türkçe arayüzün ekran görüntüsü.
- Profilin Firefox'tan ayrı olduğu ve yan yana çalışma.
- `update-upstream.sh` içindeki derleme ve test adımı.
- Windows'ta hiçbir şey denenmedi.
