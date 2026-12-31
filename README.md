# PacBWeb

[Türkçe](#türkçe) · [English](#english)

![PacBWeb](docs/readme/pacbweb-dark-dikey.png)

## Türkçe

PacBWeb, DemirArch'ın Linux ve Windows için gizlilik odaklı masaüstü tarayıcısıdır. Mozilla Firefox kaynak kodu üzerine kuruludur, Mozilla ile bağlantısı yoktur.

### Neler var?

- **Gizlilik.** Telemetri, deney, sponsorlu içerik, hesap ve yapay zekâ özelliği yok. Sayfa çevirisi bilgisayarınızda çalışır. İlk açılışta Dengeli, Sıkı ve Maksimum profillerinden birini ve DNS sağlayıcısını seçersiniz; siz bitirene kadar tarayıcı hiçbir yere bağlanmaz. uBlock Origin kurulu gelir, varsayılan arama DuckDuckGo'dur.
- **Sekmeler.** Dikey veya yatay düzen, çalışma alanları, 4 siteye kadar bölünmüş görünüm, sekme grupları ve komut paleti (`Ctrl+Shift+Boşluk`).
- **Görünüm.** Koyu, açık ve tam siyah tema, vurgu rengi, ağ isteği yapmayan yeni sekme sayfası.
- **Araçlar.** Ekran görüntüsü düzenleyicisi, okuyucuda not ve vurgu, yan panelde siteler, indirme sırası ve hız sınırı, Vim modu, şifreli yedek.
- **Geliştirici panelleri.** API testi, JSON ve JWT, yerel sunucular, çoklu ekran.

| | |
|---|---|
| ![Bölünmüş görünüm](docs/readme/pacbweb-split.png) | ![Komut paleti](docs/readme/pacbweb-palette.png) |
| ![Gizlilik ayarları](docs/readme/pacbweb-settings.png) | ![API paneli](docs/readme/pacbweb-api.png) |

### Kurulum

Paketler [sürümler sayfasında](https://github.com/demirgitbuh/pacbweb/releases). Hepsi 64 bit x86 işlemci içindir.

| Sistem | Dosya | Güncelleme |
|---|---|---|
| Windows 10 ve 11 | `PacBWeb-…-win64-setup.exe` | Kendiliğinden |
| Windows, kurulumsuz | `PacBWeb-…-win64-portable.zip` | Kendiliğinden |
| Linux | `PacBWeb-…-x86_64.AppImage` | Kendiliğinden |
| Linux | `PacBWeb-…-x86_64.flatpak` | Yalnızca bildirim, elle kurulur |
| Debian, Ubuntu | `pacbweb_…_amd64.deb` | Yalnızca bildirim, elle kurulur |

İndirdiğiniz dosyayı `SHA256SUMS` ile karşılaştırabilirsiniz:

```bash
sha256sum --check --ignore-missing SHA256SUMS
```

**Windows "bilgisayarınızı korudu" diyor.** PacBWeb'in ücretli Windows imza sertifikası yok, bu yüzden SmartScreen tanımadığı dosya için uyarır. Dosyayı bu sayfadan indirdiyseniz ve özeti `SHA256SUMS` ile aynıysa "Ek bilgi", ardından "Yine de çalıştır" seçin.

**Güncellemeler.** Tarayıcı yeni sürümü bu GitHub sayfasında arar; istekte kimlik, donanım veya kullanım bilgisi yoktur. GitHub her sunucu gibi IP adresinizi görür. Yalnızca PacBWeb'in anahtarıyla imzalanmış güncelleme kurulur. Windows, güncelleme kurulurken yönetici onayı isteyebilir.

**Boştayken kurulan bağlantılar.** Kurulumdan sonra tarayıcı eklenti güncellemeleri ve sertifika ile engelleme verileri için Mozilla'nın, filtre listeleri için uBlock Origin'in sunucularına bağlanır. Tam liste: [scripts/nettest/allowlist.json](scripts/nettest/allowlist.json).

### Bilmeniz gerekenler

- **Google Safe Browsing kapalı.** Zararlı siteleri uBlock Origin'in listeleri engeller. Bu listeler Safe Browsing kadar hızlı güncellenmez.
- **DRM'li video.** Ayrıntılar [docs/DRM.md](docs/DRM.md) içinde. Bazı film ve dizi siteleri açılmayabilir veya düşük kalitede oynatabilir.
- **İmzasız eklentiler** kapalıdır. Ayarlar'dan açılabilir; önce uyarıyı okuyun.
- **Bir site bozulursa** adres çubuğundaki "Site bozuldu mu?" düğmesi korumaları yalnızca o site için gevşetir.
- Denenmemiş olanlar dahil güncel durum: [docs/STATUS.md](docs/STATUS.md).

### Derleme

Yerelde C++ derlemeden, Mozilla'nın hazır ikilileriyle:

```bash
MOZCONFIG=$PWD/browser/config/mozconfigs/pacbweb/linux64-artifact ./mach build
```

Tam derlemeler GitHub Actions'ta yapılır (`.github/workflows/build.yml`). Mozilla dosyalarındaki her değişiklik [docs/UPSTREAM_CHANGES.md](docs/UPSTREAM_CHANGES.md) içinde gerekçesiyle yazılıdır.

## English

PacBWeb is DemirArch's privacy-focused desktop browser for Linux and Windows. It is built on the source code of Mozilla Firefox and is not affiliated with Mozilla.

### What is in it?

- **Privacy.** No telemetry, studies, sponsored content, accounts or AI features. Pages are translated on your computer. On the first start you pick one of three privacy profiles, Balanced, Strict or Maximum, and a DNS provider; the browser contacts nothing until you are done. uBlock Origin is included and DuckDuckGo is the default search engine.
- **Tabs.** Vertical or horizontal, workspaces, split view with up to four sites, tab groups and a command palette (`Ctrl+Shift+Space`).
- **Look.** Dark, light and pure black themes, an accent colour, and a new tab page that makes no requests.
- **Tools.** Screenshot editor, notes and highlights in reader view, sites in the sidebar, download queue and speed limit, Vim mode, encrypted backups.
- **Developer panels.** API requests, JSON and JWT, local servers, several screens at once.

### Install

The packages are on the [releases page](https://github.com/demirgitbuh/pacbweb/releases), all for 64-bit x86 processors.

| System | File | Updates |
|---|---|---|
| Windows 10 and 11 | `PacBWeb-…-win64-setup.exe` | Automatic |
| Windows, portable | `PacBWeb-…-win64-portable.zip` | Automatic |
| Linux | `PacBWeb-…-x86_64.AppImage` | Automatic |
| Linux | `PacBWeb-…-x86_64.flatpak` | A notice only, install by hand |
| Debian, Ubuntu | `pacbweb_…_amd64.deb` | A notice only, install by hand |

Compare your download with `SHA256SUMS`:

```bash
sha256sum --check --ignore-missing SHA256SUMS
```

**"Windows protected your PC".** PacBWeb has no paid Windows signing certificate, so SmartScreen warns about a file it does not know. If you downloaded it from this page and its checksum is the one in `SHA256SUMS`, choose "More info" and then "Run anyway".

**Updates.** The browser looks for new versions on this GitHub page. The request holds no identifier, hardware or usage data; GitHub sees your IP address, as every server does. Only updates signed with PacBWeb's key are installed. Windows may ask for an administrator's approval when an update is installed.

**Connections while idle.** After the setup the browser contacts Mozilla's servers for add-on updates and for certificate and blocking data, and the servers of uBlock Origin's lists. The complete list is [scripts/nettest/allowlist.json](scripts/nettest/allowlist.json).

### Good to know

- **Google Safe Browsing is off.** The lists of uBlock Origin block harmful sites. They are not updated as quickly as Safe Browsing.
- **DRM video.** See [docs/DRM.md](docs/DRM.md). Some film and series sites may not play, or only in low quality.
- **Unsigned extensions** are off. They can be allowed in the settings; read the warning first.
- **If a site breaks**, the "Site not working?" button in the address bar relaxes the protections for that site only.
- The current state, including what has not been tested (in Turkish): [docs/STATUS.md](docs/STATUS.md).

### Build

On your computer, without compiling C++, with Mozilla's prebuilt binaries:

```bash
MOZCONFIG=$PWD/browser/config/mozconfigs/pacbweb/linux64-artifact ./mach build
```

Full builds run in GitHub Actions (`.github/workflows/build.yml`). Every change to a Mozilla file is listed with its reason in [docs/UPSTREAM_CHANGES.md](docs/UPSTREAM_CHANGES.md).

## Lisans / License

[Mozilla Public License 2.0](LICENSE). uBlock Origin: GPL-3.0. JetBrains Mono: SIL Open Font License 1.1. "Firefox" and "Mozilla" are trademarks of the Mozilla Foundation.
