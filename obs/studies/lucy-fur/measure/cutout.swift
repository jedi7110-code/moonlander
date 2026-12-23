// mask IN OUTDIR: foreground cut-out and animal joints with Apple's Vision.
import Foundation
import Vision
import CoreImage
import AppKit
let a=CommandLine.arguments, outDir=a[1]
let ctx=CIContext()
for path in a[2...] {
  autoreleasepool {
    let url=URL(fileURLWithPath:path), name=url.deletingPathExtension().lastPathComponent
    guard let img=CIImage(contentsOf:url,options:[.applyOrientationProperty:true]) else {print(name,"unreadable");return}
    let h=VNImageRequestHandler(ciImage:img,options:[:])
    let seg=VNGenerateForegroundInstanceMaskRequest(), pose=VNDetectAnimalBodyPoseRequest(), rec=VNRecognizeAnimalsRequest()
    do {try h.perform([seg,rec])} catch {print(name,"seg failed",error.localizedDescription)}
    do {try h.perform([pose])} catch {print(name,"pose failed",error.localizedDescription)}
    var d:[String:Any]=["w":img.extent.width,"h":img.extent.height]
    if let r=rec.results?.first {d["box"]=[r.boundingBox.minX,r.boundingBox.minY,r.boundingBox.maxX,r.boundingBox.maxY];d["animals"]=rec.results!.count}
    if let r=seg.results?.first {
      // the instance that covers the animal best
      var pick=r.allInstances
      if let b=rec.results?.first?.boundingBox {
        var best=0.0
        for i in r.allInstances {
          if let m=try? r.generateScaledMaskForImage(forInstances:IndexSet(integer:i),from:h) {
            let c=CIImage(cvPixelBuffer:m), box=CGRect(x:b.minX*c.extent.width,y:b.minY*c.extent.height,width:b.width*c.extent.width,height:b.height*c.extent.height)
            let f=CIFilter(name:"CIAreaAverage",parameters:[kCIInputImageKey:c,kCIInputExtentKey:CIVector(cgRect:box)])!.outputImage!
            var px=[Float](repeating:0,count:4);ctx.render(f,toBitmap:&px,rowBytes:16,bounds:CGRect(x:0,y:0,width:1,height:1),format:.RGBAf,colorSpace:nil)
            if Double(px[0])>best {best=Double(px[0]);pick=IndexSet(integer:i)}
          }
        }
        d["fill"]=best
      }
      if let m=try? r.generateScaledMaskForImage(forInstances:pick,from:h) {
        let c=CIImage(cvPixelBuffer:m)
        try? ctx.writePNGRepresentation(of:c,to:URL(fileURLWithPath:outDir+"/"+name+".mask.png"),format:.L8,colorSpace:CGColorSpace(name:CGColorSpace.linearGray)!)
      }
    }
    if let r=pose.results?.first, let pts=try? r.recognizedPoints(.all) {
      var j:[String:[Double]]=[:]
      for (k,p) in pts where p.confidence>0.2 {j[k.rawValue.rawValue]=[Double(p.location.x),1-Double(p.location.y),Double(p.confidence)]}
      d["joints"]=j
    }
    try? JSONSerialization.data(withJSONObject:d,options:[.sortedKeys]).write(to:URL(fileURLWithPath:outDir+"/"+name+".json"))
    print(name,d["box"] != nil ? "animal":"no-animal",(d["joints"] as? [String:Any])?.count ?? 0)
  }
}
