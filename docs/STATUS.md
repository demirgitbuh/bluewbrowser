# Durum

Temel: Firefox 162.0.2 (`FIREFOX_162_0_2_RELEASE`). Son güncelleme: 2026-12-30.

## Aşamalar

| Aşama | Durum |
|---|---|
| 1. Temel | Sürüyor |
| 2. CI kanıtı | Sürüyor |
| 3. Marka ve logo | Başlamadı |
| 4. Gizlilik ve ilk açılış | Başlamadı |
| 5. Tasarım ve sekmeler | Başlamadı |
| 6. Yerleşik araçlar, içe aktarma, yedek | Başlamadı |
| 7. Geliştirici panelleri | Başlamadı |
| 8. Performans | Başlamadı |
| 9. Paketleme, güncelleme, diller | Başlamadı |
| 10. 0.1 sürümü | Başlamadı |

## Bitenler
- Fork açıldı, `pacbweb` dalı 162.0.2 etiketinden oluşturuldu.
- Mozilla iş akışları kaldırıldı, derleme iş akışı eklendi.

## Sürenler
- Yerel artifact build.
- Linux ve Windows için ilk tam CI derlemesi.

## Bilinen sorunlar ve notlar
- Geliştirme makinesinde `sudo` parola istiyor. Sistem paketi kurulamadı; `gh`, pacman paketinden kullanıcı klasörüne açıldı.
- `release` dalında 162.0.3 hazırlanıyordu ama etiketi yoktu. Etiketlenince birleştirilecek.

## Denenmeyenler
- Windows'ta hiçbir şey denenmedi.
