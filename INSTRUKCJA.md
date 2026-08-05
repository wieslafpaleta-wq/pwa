# Fragments — instalacja na telefonie przez GitHub Pages

## 1. Wrzuć pliki do repozytorium

1. Utwórz nowe repozytorium na GitHub (np. `fragments-app`) — publiczne.
2. Wgraj do niego **wszystkie pliki** z tego folderu (`index.html`, `app.js`,
   `manifest.json`, `sw.js`, cały folder `icons/`), zachowując strukturę:

```
twoje-repo/
├── index.html
├── app.js
├── manifest.json
├── sw.js
└── icons/
    ├── icon-192.png
    ├── icon-512.png
    ├── icon-maskable-192.png
    └── icon-maskable-512.png
```

Możesz to zrobić przez przeciągnięcie plików w interfejsie GitHub (Add file →
Upload files) albo przez `git push`.

## 2. Włącz GitHub Pages

1. W repozytorium wejdź w **Settings → Pages**.
2. W sekcji "Build and deployment" wybierz **Source: Deploy from a branch**.
3. Branch: `main` (lub `master`), folder: `/ (root)`.
4. Zapisz. Po chwili GitHub poda adres, np.:
   `https://twoj-login.github.io/fragments-app/`

## 3. Zainstaluj na telefonie

**Android (Chrome):**
- Wejdź na powyższy adres w Chrome.
- Powinien pojawić się baner "Dodaj do ekranu głównego" — albo wejdź w
  menu (⋮) → **Zainstaluj aplikację**.

**iPhone (Safari):**
- Wejdź na adres w Safari (musi być Safari, nie Chrome — iOS tego wymaga).
- Kliknij ikonę **Udostępnij** (kwadrat ze strzałką) → **Dodaj do ekranu
  początkowego**.

Od teraz aplikacja działa jak natywna — pełny ekran, ikona, offline (dane
zapisują się lokalnie na telefonie, nic nie wysyłamy na serwer).

## Uwaga dot. aktualizacji

Jeśli kiedyś zechcesz coś zmienić w kodzie i wgrać nową wersję na GitHub —
service worker cache'uje pliki, więc czasem trzeba **zamknąć i ponownie
otworzyć** aplikację (lub w ustawieniach przeglądarki wyczyścić dane strony),
żeby zobaczyć zmiany. Same dane (postępy, kolekcja) zostają nietknięte —
są osobno w localStorage.
