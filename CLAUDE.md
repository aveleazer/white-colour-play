# CLAUDE.md — white-colour-play

Форк [tailuge/billiards](https://github.com/tailuge/billiards) (TypeScript, three.js, GPL v3)
с режимом The White Colour (`?ruletype=whitecolour`) для thewhitecolour.org; игра —
play.thewhitecolour.org. Родительский проект — `~/projects/white-colour`: там формулировка
правила (`docs/concept.md`, источник истины), спека `docs/plans/2026-11-26-play-solo-break.md`
и задачи (префикс WC). Работаем в ветке `white-colour`; `origin` — апстрим tailuge, туда не пушим.

## Сборка и тесты

- Пакеты — yarn 4 через corepack (`corepack yarn install --immutable`), глобально ничего не ставим.
- До первого прогона тестов: `corepack yarn version-gen` (файл версии в .gitignore, без него
  падает треть наборов).
- Тесты `corepack yarn test`; линт `corepack yarn tsc --noEmit && corepack yarn eslint src test`.
  stylelint и html-validate апстрима требуют Node 22, на Node 20 не запускаются.
- Выкладка: `scripts/build-whitecolour.sh` собирает `out/` только из нужного; страница режима —
  `dist/whitecolour.html`, в `out/` она становится `index.html`.

## Где наш код

Свои файлы названы `whitecolour*`; правки в файлах апстрима помечены комментарием
«White Colour fork» (`git grep "White Colour fork"`).

## Инварианты

- Наружу ни одного запроса: сборка форка выключает сервисы апстрима (статистика, счёт, лобби,
  сокращатель ссылок), страница дополнительно закрыта CSP. Новая сетевая функция апстрима при
  слиянии — проверить, что она тоже под флагом `network`.
- Звуки и картинки апстрима в выкладку не берём: их происхождение не записано.
- GPL v3: исходники форка публичны (будущий `aveleazer/white-colour-play`), `LICENSE` и
  указание автора tailuge не трогаем, изменения отмечаем (README сверху, метки в коде),
  строка о происхождении видна в интерфейсе.
