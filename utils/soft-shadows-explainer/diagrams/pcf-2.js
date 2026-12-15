// The same edge with the basic shadow map and with PCF.

export default function ( d ) {

	d.strips( [ 'close-basic', 'close-pcf' ], { labels: [ 'Basic', 'PCF' ], wipe: [ 0.75, 0.3 ] } );

}
