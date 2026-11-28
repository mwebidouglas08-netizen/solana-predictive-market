import json, pathlib
p = pathlib.Path('package.json')
obj = json.loads(p.read_text(encoding='utf-8-sig'))
p.write_text(json.dumps(obj, indent=2) + '\n', encoding='utf-8')
s = pathlib.Path('scripts/wsl-install.sh')
s.write_bytes(s.read_bytes().lstrip(bytes([239,187,191])))
print('ok')
