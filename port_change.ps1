Get-ChildItem -Recurse -File | Where-Object FullName -notmatch 'node_modules|\\\.git\\|venv|dist' | Select-String '8100'
