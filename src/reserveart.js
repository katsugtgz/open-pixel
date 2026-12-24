// ImageGen-authored pixel sprites. Placed low and off the main paths so the
// painted silhouettes cannot be mistaken for harvest targets or block a route.
const reserveArt = (() => {
  const scenery = [
    // Timber Grove: a working clearing, not an extra source of timber.
    ['cloudroot-log-buck', 40.5,-1.77,1.01],
    ['cloudroot-fern-stump',35.27,-2.11,.91],
    ['cloudroot-cairn',40.91,2.96,.75],
    // Honeycap Glade: keep the real hive and mushrooms clearly separate.
    ['cloudroot-clover',49.20,2.12,.71],
    ['cloudroot-wicker',54.37,-1.28,.86],
    ['cloudroot-stepping-stones',54.40,3.32,1.06],
    // Prism Ridge: weathered tools by the rail, no ore colors on these props.
    ['cloudroot-ore-cart',68.92,-1.22,1.13],
    ['cloudroot-tool-roll',63.44,-2.60,.92],
    ['cloudroot-talus',68.50,3.40,1.02]
  ];
  function mount(parent,addWorldProp){
    const collection=new THREE.Group();
    collection.name='Cloudroot scenery';
    parent.add(collection);
    for(const [id,x,z,span] of scenery){
      const {group,mat,shadow}=addWorldProp(id,x,z,span,span);
      group.name=id;
      // A cutout does not need blend sorting or a 2nd draw for a hard shadow.
      mat.alphaTest=.50;
      mat.transparent=false;
      shadow.visible=false;
      collection.add(group);
    }
  }
  return {mount};
})();
