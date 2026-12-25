const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const vm = require( 'node:vm' );

const mount = {};
let rendered;
const EditorSlot = function EditorSlot() {};
const wp = {
	element: {
		createElement: ( type, props, ...children ) => ( {
			type,
			props,
			children,
		} ),
		Fragment: 'fragment',
		render: ( tree, target ) => {
			rendered = { tree, target };
		},
	},
	components: {},
	i18n: { __: ( text ) => text },
};
const window = {
	wp,
	MdsAdminUi: {
		SettingsTable() {},
		SaveBar() {},
		EditorSlot,
	},
	mdsLabelEditorData: { postId: 42 },
};
const document = { getElementById: () => mount };
vm.runInNewContext(
	fs.readFileSync(
		path.join( __dirname, '..', 'js', 'label-editor.js' ),
		'utf8'
	),
	{ window, document }
);
assert.equal( rendered.target, mount );
const slot = rendered.tree.children[ 0 ];
assert.equal( slot.type, EditorSlot );
assert.equal( slot.props.core, 'release-studio' );
assert.equal( slot.props.slot, 'label.context-actions' );
assert.equal( slot.props.postType, 'label' );
assert.equal( slot.props.context, 'edit' );
assert.equal( slot.props.renderContext.postId, 42 );
assert.equal( typeof rendered.tree.children[ 1 ].type, 'function' );
process.stdout.write( 'Label editor slot checks passed.\n' );
