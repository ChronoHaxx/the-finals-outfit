"""Mark which compiled branch each body/head paint layer belongs to.

Texturer cross-check finding 2 (1 Dec 2026): the compiled M_Skin (asm:196-230) and M_Face (asm:193-235) apply both
colour multiplies, then the tattoo lerp, then the body-paint lerp last, whatever order the items were put on.
BodyDecals composites in that order only if it knows each layer's branch: the tattoo branch (the MI binds
TattooColor) or the body-paint branch (BodyPaintColor).

Evidence, not names: the branch comes from each item definition's OverrideParameters rule, through the MI it names,
to that MI's texture parameters. Only the `branch` field of a body/head layer is written; every other field is kept.
The catalog is written as json.dumps(indent=2), its existing byte format.

  python -I scripts/shader-probe/annotate-paint-branches.py [--dry-run] --definitions DIR --content ROOT [--content ROOT ...]
"""
import argparse
import json
from pathlib import Path

RECIPIENT = {'BaseBody': 'body', 'shader_head_shader': 'head'}


def mi_branch(asset_path, roots):
    if not isinstance(asset_path, str) or not asset_path.startswith('/Game/') or '..' in asset_path:
        raise ValueError(f'Unsupported MI path {asset_path}')
    relative = asset_path[6:].split('.')[0] + '.json'
    found = next((root / relative for root in roots if (root / relative).exists()), None)
    if found is None:
        raise ValueError(f'MI not found in any content root: {asset_path}')
    names = [t['ParameterInfo']['Name'] for t in json.loads(found.read_text('utf-8'))[0]['Properties'].get('TextureParameterValues', [])]
    tattoo, paint = 'TattooColor' in names, 'BodyPaintColor' in names
    if tattoo == paint:
        raise ValueError(f'{asset_path} binds {"both" if tattoo else "neither"} TattooColor and BodyPaintColor')
    return 'tattoo' if tattoo else 'paint'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--definitions', default='public/models/reconstructed-assembly-v2/items')
    parser.add_argument('--content', action='append', required=True, help='export content roots, searched in order')
    parser.add_argument('--catalog', default='src/data/items.json')
    parser.add_argument('--dry-run', action='store_true')
    args = parser.parse_args()
    roots = [Path(r) for r in args.content]
    catalog_path = Path(args.catalog)
    catalog = json.loads(catalog_path.read_text('utf-8'))
    counts = {'items': 0, 'tattooLayers': 0, 'paintLayers': 0, 'changed': 0}
    for item in catalog:
        layers = [l for l in (item.get('decal') or {}).get('layers', []) if l['target'] in ('body', 'head')]
        if not layers:
            continue
        definition = json.loads((Path(args.definitions) / f"{item['id']}.json").read_text('utf-8'))
        branches = {}
        for rule in definition.get('properties', {}).get('ActivatesMaterialParameters', []):
            for slot in rule.get('SlotNames', []):
                target = RECIPIENT.get(slot)
                if not target:
                    continue
                branch = mi_branch((rule.get('MaterialInstance') or {}).get('AssetPathName'), roots)
                if branches.get(target, branch) != branch:
                    raise ValueError(f"{item['id']}: {target} rules disagree on the branch")
                branches[target] = branch
        counts['items'] += 1
        for layer in layers:
            branch = branches.get(layer['target'])
            if not branch:
                raise ValueError(f"{item['id']}: no material rule for its {layer['target']} layer")
            before = layer.get('branch')
            if branch == 'tattoo':
                layer['branch'] = 'tattoo'
                counts['tattooLayers'] += 1
            else:
                layer.pop('branch', None)
                counts['paintLayers'] += 1
            counts['changed'] += before != layer.get('branch')
    if not args.dry_run:
        catalog_path.write_bytes((json.dumps(catalog, indent=2) + '\n').encode('utf-8'))
    print(json.dumps({'dryRun': args.dry_run, **counts}))


if __name__ == '__main__':
    main()
