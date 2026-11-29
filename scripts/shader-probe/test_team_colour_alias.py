"""The team-colour alias (w169 follow-up, 29 Nov 2026) feeds TeamColor from FriendlyTeamColor(Override) only for the
allowlisted tiger TeamLTM leaves, and only while UseTeamColor is set. Run from scripts/shader-probe:
  python -m unittest test_team_colour_alias"""
import base64
import importlib.util
import struct
import unittest
from pathlib import Path

_spec = importlib.util.spec_from_file_location('build_materials', Path(__file__).with_name('build-materials.py'))
build_materials = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(build_materials)

BLACK = {'R': 0, 'G': 0, 'B': 0, 'A': 1}
ORANGE = {'R': 0.665387, 'G': 0.3564, 'B': 0.0185, 'A': 1}
BLUE = {'R': 0, 'G': 0.654, 'B': 1, 'A': 1}


def uniforms():
    """A buffer whose only field is TeamColor.rgb (parameter 1), as the root's preshader loads it."""
    names = [('UseTeamColor', 0), ('TeamColor', BLACK), ('FriendlyTeamColor', BLACK), ('FriendlyTeamColorOverride', BLACK)]
    load_team_colour = bytes([3]) + struct.pack('<H', 1)
    return {'UniformNumericParameters': [{'ParameterInfo': {'Name': n}, 'Value': v} for n, v in names],
            'UniformPreshaderData': {'Data': base64.b64encode(load_team_colour).decode()},
            'UniformPreshaderBufferSize': 1,
            'UniformPreshaders': [{'OpcodeOffset': 0, 'OpcodeSize': 3, 'FieldIndex': 0, 'NumFields': 1}],
            'UniformPreshaderFields': [{'Type': 'Float3', 'BufferOffset': 0, 'ComponentIndex': 0}]}


def material(name, scalars=(), vectors=()):
    info = lambda n: {'Name': n, 'Index': -1, 'Association': 'GlobalParameter'}
    return {'Name': name, 'Properties': {
        'ScalarParameterValues': [{'ParameterInfo': info(n), 'ParameterValue': v} for n, v in scalars],
        'VectorParameterValues': [{'ParameterInfo': info(n), 'ParameterValue': v} for n, v in vectors]}}


def chain(leaf, use=1, friendly=ORANGE, override=None):
    base_look = material('MI_Character_TigerPrint_BaseLook_01', vectors=[('TeamColor', BLACK)])
    vectors = [('FriendlyTeamColor', friendly)] if friendly else []
    if override:
        vectors.append(('FriendlyTeamColorOverride', override))
    return [material('M_Character_8Layers_Master'), base_look, material(leaf, [('UseTeamColor', use)], vectors)]


def team_colour(chain_):
    constants, report = build_materials.material_constants(uniforms(), chain_)
    return constants[:3], report['TeamColor']


f = lambda c: [build_materials.f32(c[k]) for k in 'RGB']


class TeamColourAlias(unittest.TestCase):
    def test_tiger_leaves_read_friendly_team_colour(self):
        for leaf in ('MI_StarterSet_Pants_Tiger_TeamLTM', 'MI_Streetwear_Hoodie_Tiger_TeamLTM'):
            constants, report = team_colour(chain(leaf))
            self.assertEqual(constants, f(ORANGE), leaf)
            self.assertEqual(report[:3], [ORANGE[k] for k in 'RGB'])

    def test_override_wins_over_friendly(self):
        constants, _ = team_colour(chain('MI_StarterSet_Pants_Tiger_TeamLTM', override=BLUE))
        self.assertEqual(constants, f(BLUE))

    def test_leaf_value_wins_over_parent(self):
        c = chain('MI_StarterSet_Pants_Tiger_TeamLTM')
        c[1]['Properties']['VectorParameterValues'].append(
            {'ParameterInfo': {'Name': 'FriendlyTeamColor', 'Index': -1, 'Association': 'GlobalParameter'}, 'ParameterValue': BLUE})
        constants, _ = team_colour(c)
        self.assertEqual(constants, f(ORANGE))

    def test_other_materials_keep_authored_team_colour(self):
        # The Cashball holds and every other team-colour instance are outside the allowlist.
        for leaf in ('MI_Cashball_Shirt_TeamLTM', 'MI_StarterSet_Pants_Tiger'):
            constants, _ = team_colour(chain(leaf))
            self.assertEqual(constants, [0.0, 0.0, 0.0], leaf)

    def test_unset_use_team_colour_keeps_authored_value(self):
        constants, _ = team_colour(chain('MI_StarterSet_Pants_Tiger_TeamLTM', use=0))
        self.assertEqual(constants, [0.0, 0.0, 0.0])

    def test_gated_leaf_without_friendly_colour_is_refused(self):
        with self.assertRaisesRegex(ValueError, 'FriendlyTeamColor'):
            team_colour(chain('MI_StarterSet_Pants_Tiger_TeamLTM', friendly=None))


if __name__ == '__main__':
    unittest.main()
