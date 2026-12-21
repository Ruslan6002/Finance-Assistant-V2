param($stage,$next)
node --test core.test.ts
if ($LASTEXITCODE) {throw 'tests'}
$sha=git rev-parse --short HEAD
"Этап $stage. Предыдущий SHA $sha. Далее $next. Внешние проверки требуют образцов и iPhone. Текущий SHA через git rev-parse HEAD." | Set-Content PROJECT_STATE.md
"$stage → $next" | Add-Content TASKS.md
git add .
git commit -qm $stage
