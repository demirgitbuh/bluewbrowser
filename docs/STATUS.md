# Durum

Temel: Firefox 162.0.2 (`FIREFOX_162_0_2_RELEASE`). Son güncelleme: 2026-12-31.

## Aşamalar

| Aşama | Durum |
|---|---|
| 1. Temel | Bitti |
| 2. CI kanıtı | Bitti |
| 3. Marka ve logo | Sürüyor |
| 4. Gizlilik ve ilk açılış | Bitti |
| 5. Tasarım ve sekmeler | Bitti |
| 6. Yerleşik araçlar, içe aktarma, yedek | Bitti |
| 7. Geliştirici panelleri | Bitti |
| 8. Performans | Bitti |
| 9. Paketleme, güncelleme, diller | Sürüyor |
| 10. 0.1 sürümü | Sürüyor |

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
- 6. aşama: ekran görüntüsü düzenleyicisi (ok, kutu, yazı, vurgu, gerçek karartma), okuyucuda vurgu ve not (Markdown dışa aktarma), yan panelde siteler, indirme sırası, hız sınırı ve klasör kuralları, PacBWeb verisini de içeren şifreli yedek, Firefox/LibreWolf/Zen ve Chromium ailesinden içe aktarma (Flatpak yolları dahil).
- Yedek, boş profile geri yüklendiğinde yer imi, geçmiş, parola, çerez, ayar, izin, oturum, not, panel, çalışma alanı, duvar kâğıdı ve tema aynı kaldı (`tests/marionette/test_pacbweb_backup.py`, iki kez üst üste).
- Ağ testi: CI paketinde üç profil de 10'ar dakika boşta kaldı, izin listesi dışında bağlantı yok (hem CI'de hem geliştirme makinesinde, çalıştırma 52877677180).
- Paketteki uBlock Origin imzalı, etkin, özel pencerelerde çalışıyor, kaldırılınca geri gelmiyor (`scripts/buildcheck/ublock.py`).
- DNS seçimi ayarlarda da Quad9, Mullvad veya özel adres olarak değiştirilebiliyor.
- Ekran görüntüleri iki sekme düzeninde, üç temada, 1366x768 ve 1920x1080 boyutlarında alındı. 1366x768 yeni sekme ve 1920x1080 ayarlar sayfası incelendi.
- 7. aşama: geliştirici araçlarına dört panel eklendi. API testi (koleksiyon, değişken, geçmiş, cURL), JSON/JWT (tamamen çevrimdışı), yerel sunucular ve çoklu ekran. Kayıtlı istekler parola anahtarıyla şifreli saklanıyor ve yalnızca şifreli yedeğe giriyor.
- 8. aşama: bellek azalınca en eski sekme boşaltılıyor. Ses çalan, görüşmede olan, sabitlenmiş, indirme yapan, form doldurulan ve ekranda görünen sekmeler korunuyor. Linux'ta tetiklendiği testte görüldü (eşik yükseltilerek; bellek gerçekten doldurulmadı).
- 4 GB ve altındaki bilgisayarlarda süreç sayısı ve önbellekler küçülüyor.
- Ölçüm (`docs/BENCHMARK.md`): Artix'in Firefox 162.0.2 paketine göre soğuk açılış %7 yavaş, 10 sekmede bellek %9 az. Sınır %10.

- Çoklu ekran paneli CI derlemesinde üç genişlikte sınandı (`scripts/buildcheck/screens.py`, geliştirme makinesinde).
- Ağ testi 7. aşamanın CI paketinde de geçti: üç profil 10'ar dakika, sihirbaz 3 dakika (çalıştırma 52894829701).
- Windows paketindeki adlar tarandı. Kaldırıcı, kurulu bir Firefox'un kayıt defteri alanına ve kısayoluna dokunabiliyordu; bütün adlar PacBWeb'e çevrildi.
- Güncelleme, geliştirme makinesinde artifact paketiyle denendi (`scripts/update/test_update.py`): imzalı sürüm kuruldu; yanlış anahtar, değişmiş dosya, imzasız dosya, başka kanal ve eski sürüm reddedildi.
- `make_release.py` geçici bir anahtarla denendi; başka bir anahtarı reddediyor.
- Türkçe arayüz 12 görünümde (iki düzen, üç tema, iki boyut) ve altı özellikte incelendi (`docs/readme/`).

## Sürenler
- CI'de dil paketleri, AppImage, .deb, Flatpak, Windows kurulumu, taşınabilir paket ve güncelleme denetimi.
- Güncelleme anahtarı: depodaki sertifika yer tutucudur, özel anahtarı yoktur. Bakımcı `scripts/update/new_key.sh` ile anahtarı üretip iki açık dosyayı commit etmeli ve `PACBWEB_UPDATE_KEY` gizli değerini eklemeli. **Yayımlanacak paketler bundan sonra derlenmeli**, yoksa kurulan tarayıcılar kendini hiç güncelleyemez. `release.yml` bu durumda taslağa uyarı yazar.

## Bilinen sorunlar ve notlar
- Geliştirme makinesinde `sudo` parola istiyor. Sistem paketi kurulamadı; `gh`, pacman paketinden kullanıcı klasörüne açıldı.
- `release` dalında 162.0.3 hazırlanıyordu ama etiketi yoktu. Etiketlenince birleştirilecek.

- Geliştirme klonunda dosya içerikleri gerektikçe iner (`blob:none`). Tek parça tam klon 2 GB'ta koptuğu için geçmiş parça parça indiriliyor.
- Artifact build'de uygulama kimliği Mozilla'nın ikilisinden gelir (`about:support` "Firefox" yazar).
- 30-31 Aralık 2026'da GitHub Actions arızası yüzünden ilk derleme saatlerce kuyrukta kaldı.
- Push sunucusuna yalnızca bir site push aboneliği aldığında bağlanılır (`pacbweb.push.onDemand`).
- OpenH264 kapalı, çünkü Cisco sunucusundan iner ve izin listesinde değil. Yalnızca H.264 kullanan görüntülü görüşme siteleri bundan etkilenebilir.
- Ağ testi yalnızca CI derlemesinde geçerli. Yerel artifact build'in başlatıcısı Mozilla'nın ikilisidir ve Mozilla'nın güncelleme adresini taşır.
- Firefox yedekleri PacBWeb'de açılmaz; Firefox profili içe aktarma ile alınır.
- Ana parolası olan bir Firefox profilinden parolalar otomatik alınmaz, CSV dosyası gerekir. Linux'ta Chromium ailesinin parolaları da CSV ile alınır.
- Ekran görüntüsü seçim düğmeleri web sayfasının içinde çizildiği için sistem yazı tipini kullanır.
- uBlock, yan panel sitelerinin isteklerini sekme dışı istek olarak görür; siteye özel kurallar farklı davranabilir.
- Google Safe Browsing kapalı; zararlı siteleri uBlock listeleri engeller. Ayarlarda yazıyor.
- HTTPS-Only yalnızca otomatik test profilinde kapalı, tarayıcıda açık.
- .deb ve Flatpak için paket deposu yok; tarayıcı yalnızca yeni sürümü bildirir.
- Windows kurulum programı yalnızca İngilizcedir.
- Güncelleyici eski bir Firefox sürümüne dönüşü reddeder, ama aynı Firefox sürümünün daha eski bir PacBWeb derlemesini imzası geçerliyse kabul eder.
- Windows'ta bakım hizmeti olmadığı için güncelleme yönetici onayı isteyebilir.
- Widevine VMP imzası yok; bazı DRM'li siteler açılmaz (`docs/DRM.md`).
- `L10NBASEDIR` yanlışsa paketleme hata vermeden boş dil dosyası üretir. `scripts/l10n/check.py` bunu yakalar.
- Bilerek bozulan Mozilla testleri `docs/UPSTREAM_TESTS.md` içinde.

## Denenmeyenler
- Çökme penceresi (Rust): CI derlemesinde henüz denenmedi.
- Sekme sürükleme gerçek fareyle denenmedi; testler yapay sürükleme olayları kullanıyor.
- Sistem anahtarlığı olmayan Linux'ta şifreli yedek.
- İçe aktarma gerçek profillerle denenmedi; testler yapay profiller kullanıyor.
- Yan panel sitelerinde kamera, mikrofon ve bildirim izinleri.
- Widevine ile video oynatma; hangi sitelerin çalıştığı bilinmiyor.
- Gerçek GitHub sürüm sayfasından güncelleme (yayımlanmış sürüm yok).
- `update-upstream.sh` içindeki derleme ve test adımı.
- 4 GB belleği olan gerçek bir bilgisayar.
- Hız ve bellek ölçümü görünür pencereyle ve gerçek sitelerle yapılmadı.
- Windows'ta denenmedi: kurulum, kaldırma, taşınabilir paket, güncelleme, varsayılan tarayıcı, Firefox ile yan yana kullanım, bütün arayüz.
