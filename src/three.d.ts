import * as THREE from 'three'

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      ambientLight: any
      directionalLight: any
      mesh: any
      boxGeometry: any
      cylinderGeometry: any
      torusGeometry: any
      sphereGeometry: any
      planeGeometry: any
      meshStandardMaterial: any
      meshPhysicalMaterial: any
      meshBasicMaterial: any
      meshPhongMaterial: any
      group: any
      lineBasicMaterial: any
      bufferGeometry: any
      bufferAttribute: any
    }
  }
}
