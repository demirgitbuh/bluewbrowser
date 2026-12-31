# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

## Hakkında penceresi

pacbweb-about-origin = { -brand-short-name }, Mozilla Firefox kaynak kodu üzerine kuruludur. Mozilla ile bağlantısı yoktur.
pacbweb-about-credits = <label data-l10n-name="credits">Firefox’u geliştirenlere</label> teşekkürler.
pacbweb-about-source = Kaynak kod
pacbweb-about-issues = Sorun bildir

## Ayarlar

pacbweb-settings-general = Genel
    .title = Genel
pacbweb-settings-general-section =
    .heading = Genel

## Gizlilik profilleri

pacbweb-privacy-profile =
    .label = Gizlilik profili
    .description = Üçünde de izleyiciler engellenir ve her sitenin çerezleri ayrı tutulur.
pacbweb-privacy-balanced =
    .label = Dengeli
    .description = Siteler çalışmaya devam ederken parmak izi takibini azaltır. Tarayıcı kapanınca hiçbir şey silinmez.
pacbweb-privacy-strict =
    .label = Sıkı
    .description = Parmak izi takibine direnir: siteler genel bir saat dilimi, dil ve pencere boyutu görür. Kapanışta, izin verdiğiniz siteler dışında çerezler ve site verileri silinir.
pacbweb-privacy-maximum =
    .label = Maksimum
    .description = Sıkı profile ek olarak sayfaların çevresinde boşluk bırakılır, WebGL ve DRM’li video kapalıdır. Kapanışta çerezler, geçmiş, önbellek ve oturum silinir. Bazı siteler bozulur.

pacbweb-settings-privacy =
    .label = Gizlilik
pacbweb-privacy-customized =
    .message = Bu profilin bazı ayarlarını değiştirdiniz.
pacbweb-privacy-restore = Profil ayarlarını geri yükle
pacbweb-malicious-sites =
    .label = Zararlı siteleri uBlock Origin engeller
    .description = { -brand-short-name }, Google Güvenli Gezinti’yi kullanmaz; hiçbir adres Google’a sorulmaz. uBlock Origin’i kapatır veya kaldırırsanız bilinen zararlı siteler artık engellenmez.

## Tema

pacbweb-settings-theme =
    .label = Tema ve renk

pacbweb-theme =
    .label = Tema
pacbweb-theme-dark =
    .label = Koyu
pacbweb-theme-light =
    .label = Açık
pacbweb-theme-black =
    .label = Tam siyah
pacbweb-theme-system =
    .label = Sistemi izle
pacbweb-theme-accent =
    .label = Vurgu rengi
pacbweb-theme-accent-reset = Varsayılanı kullan

## Kurulum sihirbazı

pacbweb-firstrun-title = { -brand-short-name } kurulumu
# Variables:
#   $step (Number) - Geçerli adım
#   $total (Number) - Adım sayısı
pacbweb-firstrun-progress = Adım { $step }/{ $total }
pacbweb-firstrun-privacy-heading = Ne kadar gizlilik istersiniz?
pacbweb-firstrun-dns-heading = Site adreslerini kim çözsün?
pacbweb-firstrun-dns =
    .label = Şifreli DNS
    .description = Ağınız şifreli sorguları göremez. Hizmete ulaşılamazsa sayfalar, hizmet geri gelene kadar açılmaz.
pacbweb-firstrun-dns-quad9 =
    .label = Quad9
    .description = Bilinen zararlı siteleri de engeller. İsviçre merkezlidir.
pacbweb-firstrun-dns-mullvad =
    .label = Mullvad
    .description = Filtreleme yapmaz. İsveç merkezlidir.
pacbweb-firstrun-dns-system =
    .label = Sistem
    .description = Bilgisayarınızın kendi ayarlarını kullanır. Sorgular şifresiz olabilir.
pacbweb-firstrun-layout-heading = Sekmeler nerede dursun?
pacbweb-firstrun-layout =
    .label = Sekme düzeni
    .description = Seçtikçe arkadaki pencere değişir.
pacbweb-firstrun-layout-vertical =
    .label = Dikey, solda
pacbweb-firstrun-layout-horizontal =
    .label = Yatay, üstte
pacbweb-firstrun-theme-heading = Renklerinizi seçin
pacbweb-firstrun-import-heading = Verilerinizi getirin
pacbweb-firstrun-import-text = Yer imlerini, geçmişi ve diğer verileri bu bilgisayardaki başka bir tarayıcıdan kopyalayın. Diğer tarayıcı değiştirilmez.
pacbweb-firstrun-import-button = Bitir ve içe aktar…
pacbweb-firstrun-skip = Kurulumu atla
pacbweb-firstrun-back = Geri
pacbweb-firstrun-next = İleri
pacbweb-firstrun-done = Gezinmeye başla

## Site onarımı

pacbweb-site-repair-button =
    .tooltiptext = Site bozuldu mu?
    .aria-label = Site bozuldu mu?
pacbweb-site-repair-title = Site bozuldu mu?
# Variables:
#   $host (String) - The address of the site.
pacbweb-site-repair-offer = { $host } bu korumalardan biri yüzünden bozulmuş olabilir. Korumaları yalnızca bu site için kapatabilirsiniz.
pacbweb-site-repair-relaxed = { $host } için şu korumalar kapalı:
pacbweb-site-repair-clean = { $host } sitesini bozabilecek korumaların hepsi zaten kapalı.
pacbweb-site-repair-tracking = İzleyici, çerez ve parmak izi toplayıcı engelleme
pacbweb-site-repair-fingerprinting = Genel saat dilimi, dil ve pencere boyutu
pacbweb-site-repair-webgl = WebGL engelleme
pacbweb-site-repair-ublock = Bu işlem uBlock Origin’i değiştirmez. Onu bir sitede kapatmak için araç çubuğundaki kendi düğmesini kullanın.
pacbweb-site-repair-relax = Kapat ve yeniden yükle
pacbweb-site-repair-undo = Korumaları yeniden aç

## Site izinleri

pacbweb-permission-webgl = WebGL 3B grafiklerini kullanma

## Çökme raporları

pacbweb-crashes-local = { -brand-short-name } çökme raporlarını bu bilgisayarda tutar, hiçbir yere göndermez. 180 günden eski raporlar silinir.
pacbweb-crashes-none = Çökme raporu yok.
pacbweb-crashes-warning = Bir raporu paylaşacaksanız önce içine bakın. Bellek dökümünde sayfa içerikleri, adresler ve parolalar gibi kişisel veriler bulunabilir. GitHub kaydına sizin yerinize hiçbir dosya eklenmez.
pacbweb-crashes-folder = Klasörü aç
pacbweb-crashes-issue = GitHub’da sorun kaydı aç
pacbweb-crashes-delete-description = Bu bilgisayardaki bütün çökme raporları silinir. Bu işlem geri alınamaz.

## Ana parola

pacbweb-primary-password-message = Parolalarınız bu bilgisayarda saklanıyor. Ana parola belirlemezseniz dosyalarınıza erişebilen herkes onları okuyabilir.
pacbweb-primary-password-button =
    .label = Ana parola belirle…
    .accesskey = A

## Çalışma alanları

pacbweb-workspaces =
    .aria-label = Çalışma alanları
pacbweb-workspace-button =
    .tooltiptext = { $name }
    .aria-label = { $name }
pacbweb-workspace-button-first =
    .tooltiptext = Ana
    .aria-label = Ana
pacbweb-workspace-item =
    .label = { $name }
pacbweb-workspace-item-first =
    .label = Ana
pacbweb-workspace-first-name = Ana
pacbweb-workspace-add =
    .tooltiptext = Yeni çalışma alanı
    .aria-label = Yeni çalışma alanı
pacbweb-workspace-edit =
    .label = Çalışma alanını düzenle…
pacbweb-workspace-move-back =
    .label = Geriye taşı
pacbweb-workspace-move-forward =
    .label = İleriye taşı
pacbweb-workspace-delete =
    .label = Çalışma alanını sil, sekmelerini koru
pacbweb-workspace-move-tab =
    .label = Çalışma alanına taşı
pacbweb-workspace-new-title = Yeni çalışma alanı
pacbweb-workspace-edit-title = Çalışma alanını düzenle
pacbweb-workspace-container =
    .label = Yeni sekmelerin açılacağı kapsayıcı
pacbweb-workspace-no-container =
    .label = Kapsayıcı yok
pacbweb-workspace-save = Kaydet
pacbweb-workspace-cancel = Vazgeç

## Komut paleti

pacbweb-palette-menu =
    .label = Komut paleti…
pacbweb-palette =
    .aria-label = Komut paleti
pacbweb-palette-input =
    .placeholder = Sekme, sayfa, ayar ve komut ara
    .aria-label = Sekme, sayfa, ayar ve komut ara
pacbweb-palette-results =
    .aria-label = Sonuçlar
pacbweb-palette-empty = Sonuç yok
pacbweb-palette-type-tab = Sekme
pacbweb-palette-type-workspace = Çalışma alanı
pacbweb-palette-type-command = Komut
pacbweb-palette-type-setting = Ayar
pacbweb-palette-type-bookmark = Yer imi
pacbweb-palette-type-history = Geçmiş
pacbweb-palette-shortcuts = Klavye kısayolları
pacbweb-palette-new-workspace = Yeni çalışma alanı
pacbweb-palette-toggle-layout = Dikey ve yatay sekmeler arasında geç
pacbweb-palette-duplicate-tab = Bu sekmeyi çoğalt
pacbweb-palette-pin-tab = Bu sekmeyi sabitle
pacbweb-palette-unpin-tab = Bu sekmenin sabitlemesini kaldır
pacbweb-palette-mute-tab = Bu sekmenin sesini kapat veya aç
pacbweb-palette-theme-dark = Tema: koyu
pacbweb-palette-theme-light = Tema: açık
pacbweb-palette-theme-black = Tema: tam siyah
pacbweb-palette-theme-system = Tema: sisteme uy

## Bölünmüş görünüm

pacbweb-split-add =
    .label = Bir site daha ekle
pacbweb-split-add-tab =
    .label = Bölünmüş görünüme ekle
pacbweb-split-columns =
    .label = Yan yana
pacbweb-split-rows =
    .label = Alt alta
pacbweb-split-grid =
    .label = Izgara
pacbweb-split-close-all =
    .label = Tüm sekmeleri kapat
pacbweb-split-handle =
    .aria-label = Bölünmüş görünüm sekmelerini boyutlandır
pacbweb-split-tab-label = { $label }, Bölünmüş görünüm, { $index } / { $total }

## Yeni sekme sayfası

pacbweb-newtab-title = Yeni sekme
pacbweb-newtab-shortcuts =
    .aria-label = Kısayollar
pacbweb-newtab-customize =
    .title = Bu sayfayı özelleştir
pacbweb-newtab-customize-title = Özelleştir
pacbweb-newtab-wallpaper = Duvar kâğıdı
pacbweb-newtab-wallpaper-own = Kendi resmini kullan…
pacbweb-newtab-wallpaper-pick = Duvar kâğıdı seç
pacbweb-newtab-wallpaper-failed = Bu dosya desteklenen bir resim değil ya da 25 MB’tan büyük.
pacbweb-newtab-shortcut-add = Kısayol ekle
pacbweb-newtab-shortcut-edit-title = Kısayolu düzenle
pacbweb-newtab-shortcut-name = Ad
pacbweb-newtab-shortcut-address = Adres
pacbweb-newtab-shortcut-invalid = example.com gibi bir web adresi girin.
pacbweb-newtab-shortcut-remove = Kaldır
pacbweb-newtab-shortcut-cancel = Vazgeç
pacbweb-newtab-shortcut-save = Kaydet
pacbweb-newtab-shortcut-edit =
    .title = { $title } kısayolunu düzenle
pacbweb-newtab-trackers =
    { $count ->
        [one] { $count } izleyici engellendi
       *[other] { $count } izleyici engellendi
    }
pacbweb-newtab-wallpaper-none =
    .title = Duvar kâğıdı yok
    .aria-label = Duvar kâğıdı yok
pacbweb-newtab-wallpaper-dunes =
    .title = Kumullar
    .aria-label = Kumullar
pacbweb-newtab-wallpaper-orbit =
    .title = Yörünge
    .aria-label = Yörünge
pacbweb-newtab-wallpaper-ridge =
    .title = Dağlar
    .aria-label = Dağlar
pacbweb-newtab-wallpaper-tiles =
    .title = Karolar
    .aria-label = Karolar
pacbweb-newtab-show-clock = Saat ve tarih
pacbweb-newtab-show-search = Arama kutusu
pacbweb-newtab-show-shortcuts = Kısayollar
pacbweb-newtab-show-trackers = Engellenen izleyici sayısı
pacbweb-newtab-settings =
    .label = Yeni sekme sayfası
    .description = Bu sayfa hiçbir ağ isteği yapmaz. Kısayollar sayfanın kendisinde düzenlenir.
pacbweb-newtab-settings-clock =
    .label = Saat ve tarih
pacbweb-newtab-settings-search =
    .label = Arama kutusu
pacbweb-newtab-settings-shortcuts =
    .label = Kısayollar
pacbweb-newtab-settings-trackers =
    .label = Engellenen izleyici sayısı
    .description = Yerleşik korumanın engellediklerini sayar. uBlock Origin kendi sayımını tutar.
pacbweb-newtab-settings-wallpaper =
    .label = Duvar kâğıdı
pacbweb-newtab-settings-wallpaper-none =
    .label = Duvar kâğıdı yok
pacbweb-newtab-settings-wallpaper-dunes =
    .label = Kumullar
pacbweb-newtab-settings-wallpaper-orbit =
    .label = Yörünge
pacbweb-newtab-settings-wallpaper-ridge =
    .label = Dağlar
pacbweb-newtab-settings-wallpaper-tiles =
    .label = Karolar
pacbweb-newtab-settings-wallpaper-custom =
    .label = Kendi resmin
pacbweb-newtab-settings-wallpaper-pick =
    .label = Resim seç…

## Vim modu

pacbweb-vim-site =
    .label = Bu sitede Vim modu
pacbweb-vim-settings =
    .label = Vim modu
pacbweb-vim-settings-enabled =
    .label = Web sayfalarında Vim tuşlarını kullan
    .description = h j k l: kaydır. d u: yarım sayfa. gg G: başa, sona git. f: bağlantıyı harfleriyle aç. /: bul. x X: sekmeyi kapat, geri aç. gt gT: sonraki, önceki sekme. Metin kutularında çalışmaz; Araçlar menüsünden tek bir site için kapatılabilir.

## Ekran görüntüsü düzenleyicisi

pacbweb-screenshot-edit = Düzenle
    .title = Resmin üzerine çiz
    .aria-label = Düzenle
pacbweb-screenshot-tools =
    .aria-label = Çizim araçları
pacbweb-screenshot-arrow = Ok
pacbweb-screenshot-box = Kutu
pacbweb-screenshot-text = Metin
pacbweb-screenshot-highlight = Vurgula
pacbweb-screenshot-redact = Karart
    .title = Alanı siyahla değiştirir. Altındaki içerik kaydedilen resimde bulunmaz.
pacbweb-screenshot-undo = Geri al
pacbweb-screenshot-redo = Yinele
pacbweb-screenshot-color =
    .aria-label = Renk
    .title = Renk
pacbweb-screenshot-text-input =
    .placeholder = Yazılacak metin
    .aria-label = Yazılacak metin
pacbweb-screenshot-surface =
    .aria-label = Resim. Çizmek için sürükleyin. Klavyeyle: Enter işaret ekler, ok tuşları taşır, Shift ile ok tuşları boyutlandırır, Delete siler.

## Okuyucu notları

pacbweb-notes-highlight = Vurgula
pacbweb-notes-add = Vurgula ve not yaz
pacbweb-notes-toggle =
    .title = Notlar
    .aria-label = Notlar
pacbweb-notes-panel =
    .aria-label = Bu yazıdaki notlar
pacbweb-notes-heading = Notlar
pacbweb-notes-empty = Vurgulamak veya hakkında not yazmak için yazıdan metin seçin.
pacbweb-notes-export = Markdown olarak kaydet…
pacbweb-notes-text =
    .placeholder = Not yaz
    .aria-label = Not yaz
pacbweb-notes-remove = Kaldır
pacbweb-notes-missing = Bu metin artık yazıda yok.
pacbweb-notes-export-all =
    .label = Tüm okuyucu notlarını dışa aktar…
pacbweb-notes-file-name = Okuyucu notları
pacbweb-notes-save-title = Notları kaydet

## Kenar çubuğundaki siteler

pacbweb-web-panel-add =
    .label = Kenar çubuğuna site ekle…
pacbweb-web-panel-back =
    .tooltiptext = Geri
    .aria-label = Geri
pacbweb-web-panel-reload =
    .tooltiptext = Yenile
    .aria-label = Yenile
pacbweb-web-panel-home =
    .tooltiptext = Başlangıç sayfasına git
    .aria-label = Başlangıç sayfasına git
pacbweb-web-panel-mute =
    .tooltiptext = Sesi kapat
    .aria-label = Sesi kapat
pacbweb-web-panel-tab =
    .tooltiptext = Sekmede aç
    .aria-label = Sekmede aç
pacbweb-web-panel-edit =
    .tooltiptext = Düzenle
    .aria-label = Düzenle
pacbweb-web-panel-menu-edit =
    .label = Düzenle…
pacbweb-web-panel-menu-sleep =
    .label = Uykuya al
pacbweb-web-panel-menu-remove =
    .label = Kaldır…
pacbweb-web-panel-remove-title = { $name } kaldırılsın mı?
pacbweb-web-panel-remove-text = Site kenar çubuğundan kaldırılır.
pacbweb-web-panel-remove-container = Site kenar çubuğundan kaldırılır. Kapsayıcısı, çerezleri ve site verileriyle birlikte silinir.
pacbweb-web-panel-remove = Kaldır
pacbweb-web-panel-edit-title = Siteyi düzenle
pacbweb-web-panel-new-title = Kenar çubuğuna site ekle
pacbweb-web-panel-url =
    .label = Adres
pacbweb-web-panel-name =
    .label = Ad
pacbweb-web-panel-mobile =
    .label = Mobil sürümü iste
pacbweb-web-panel-container =
    .label = Kapsayıcı
pacbweb-web-panel-own-container =
    .label = Kendi kapsayıcısı

## İndirmeler

pacbweb-downloads-settings =
    .label = Sıra, hız ve klasörler
pacbweb-downloads-active =
    .label = Aynı anda inecek dosya sayısı
    .description = Diğerleri sırasını bekler. 0, sınır yok demektir.
pacbweb-downloads-speed =
    .label = Hız sınırı (saniyede KB)
    .description = Bütün indirmelerin toplamı için. 0, sınır yok demektir.
pacbweb-downloads-rules = Klasör kuralları: bir türdeki veya bir siteden gelen dosyaları kendi klasörüne kaydeder. Eşleşen ilk kural geçerlidir.
pacbweb-downloads-rule-types =
    .label = Dosya türleri
    .placeholder = pdf, epub
pacbweb-downloads-rule-site =
    .label = Site
    .placeholder = example.com
pacbweb-downloads-rule-folder =
    .label = Klasör
pacbweb-downloads-rule-remove =
    .title = Kuralı kaldır
    .aria-label = Kuralı kaldır
pacbweb-downloads-rule-add = Kural ekle
pacbweb-downloads-waiting = Sırada

## İçe aktarma

pacbweb-import-firefox = Firefox
pacbweb-import-librewolf = LibreWolf
pacbweb-import-zen = Zen

pacbweb-import-passwords-heading = { $browser } parolalarını içe aktar
pacbweb-import-passwords-open = O tarayıcının parola yöneticisini açıp ayarlarına girin.
pacbweb-import-passwords-export = Parolaları dışa aktarın. Bir CSV dosyası elde edersiniz.
pacbweb-import-passwords-select = Buraya dönüp o dosyayı seçin.
pacbweb-import-passwords-delete = Bu dosya şifreli değildir ve { -brand-short-name } onu silmez. İçe aktarma bitince dosyayı kendiniz silin.
