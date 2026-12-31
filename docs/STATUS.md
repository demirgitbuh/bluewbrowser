# Durum

Temel: Firefox 162.0.2 (`FIREFOX_162_0_2_RELEASE`). Son güncelleme: 2026-12-31.

## Aşamalar

| Aşama | Durum |
|---|---|
| 1. Temel | Bitti |
| 2. CI kanıtı | Bitti |
| 3. Marka ve logo | Sürüyor |
| 4. Gizlilik ve ilk açılış | Sürüyor |
| 5. Tasarım ve sekmeler | Bitti |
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
- Ağ testi (`scripts/nettest/nettest.py`): sihirbaz bitmeden 3 dakikada hiç bağlantı yok. Bu ölçüm bir sızıntı buldu (uBlock kurulurken AMO sorgusu); düzeltildi.
- CI (çalıştırma 52862426480, `e3698f1`): Linux derlemesi 1 sa 14 dk, Windows derlemesi 1 sa 24 dk, ikisi de ücretsiz makinede. Değiştirilmemiş Firefox'ta Linux 1 sa 51 dk sürdü; Windows o turda yapılandırmada durmuştu.
- CI'nin Linux derlemesinde ölçüldü: profil `~/.config/demirarch/pacbweb` altında; Firefox ile aynı anda açılıyor; WebGL izni çalışıyor (izinli sayfadaki yabancı çerçevede yine kapalı); kapanışta silme üç profilde de doğru, izin listesindeki site korunuyor (`scripts/buildcheck/privacy.py`).
- 5. aşama: JetBrains Mono (her arayüz metni testle taranıyor), çalışma alanları, komut paleti (`Ctrl+Shift+Space`), 4 siteye kadar bölünmüş görünüm, ağ isteği yapmayan yeni sekme sayfası, Vim modu, yalnızca `transform`/`opacity` kullanan sekme animasyonları.
- Ekran görüntüleri iki sekme düzeninde, üç temada, 1366x768 ve 1920x1080 boyutlarında alındı. 1366x768 yeni sekme ve 1920x1080 ayarlar sayfası incelendi.

## Sürenler
- Marka kalıntıları: `CustomIconManager` simgeleri (Firefox logoları) ve NSIS dosyalarındaki Mozilla yardım adresleri. Güncelleme adresi, kurucu telemetrisi ve `MozillaMaintenance` hizmeti kaldırıldı; sıradaki CI derlemesiyle doğrulanacak.
- Ağ testi ve gizlilik kontrolleri CI'ye eklendi, ilk sonuçları bekleniyor.

## Bilinen sorunlar ve notlar
- Geliştirme makinesinde `sudo` parola istiyor. Sistem paketi kurulamadı; `gh`, pacman paketinden kullanıcı klasörüne açıldı.
- `release` dalında 162.0.3 hazırlanıyordu ama etiketi yoktu. Etiketlenince birleştirilecek.

- Geliştirme klonunda dosya içerikleri gerektikçe iner (`blob:none`). Tek parça tam klon 2 GB'ta koptuğu için geçmiş parça parça indiriliyor.
- Artifact build'de uygulama kimliği Mozilla'nın ikilisinden gelir (`about:support` "Firefox" yazar).
- 30-31 Aralık 2026'da GitHub Actions arızası yüzünden ilk derleme saatlerce kuyrukta kaldı.
- Push sunucusuna yalnızca bir site push aboneliği aldığında bağlanılır (`pacbweb.push.onDemand`).
- OpenH264 kapalı, çünkü Cisco sunucusundan iner ve izin listesinde değil. Yalnızca H.264 kullanan görüntülü görüşme siteleri bundan etkilenebilir.
- Google Safe Browsing kapalı; zararlı siteleri uBlock listeleri engeller. Ayarlarda yazıyor.
- HTTPS-Only yalnızca otomatik test profilinde kapalı, tarayıcıda açık.
- Bilerek bozulan Mozilla testleri `docs/UPSTREAM_TESTS.md` içinde.

## Denenmeyenler
- Çökme penceresi (Rust): CI derlemesinde henüz denenmedi.
- Sekme sürükleme gerçek fareyle denenmedi; testler yapay sürükleme olayları kullanıyor.
- Türkçe arayüzün ekran görüntüsü.
- `update-upstream.sh` içindeki derleme ve test adımı.
- Windows'ta hiçbir şey denenmedi.
