# GitHub Pages для V2

Репозиторий https://github.com/Ruslan6002/Finance-Assistant-V2. Разработка в develop. Settings → Pages → GitHub Actions. В окружении github-pages разрешить develop.

Push в develop запускает Finance. После npm ci, аудита, TypeScript, Prettier, Node, сборки и Playwright публикуется только dist. При сбое откройте Actions и изучите первый упавший шаг. Для повторной публикации без изменения кода запустите Finance вручную на develop. Для отката верните код проверенного выпуска новым коммитом с учётом совместимости базы. Не удаляйте данные браузера.

Адрес https://ruslan6002.github.io/Finance-Assistant-V2/. Проверьте версию в настройках, готовность офлайн, перезагрузку и локальное сохранение на изолированном примере. Не запускайте через file://.
