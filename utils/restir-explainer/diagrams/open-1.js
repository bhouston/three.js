// The cold open: three scenes of the example, one after another.

export default function ( d ) {

	const second = d.cue( 'in real time' ), third = d.cue( 'The lamps move' );

	d.video( 'tunnel', { duration: second } );
	d.video( 'lanterns', { at: second, duration: third - second } );
	d.video( 'room', { at: third } );

}
