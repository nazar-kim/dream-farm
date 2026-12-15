# 3D 모델(.glb / .gltf / .fbx) 에셋 안내

외부에서 준비한 `.glb`, `.gltf`, `.fbx` 파일을 이 폴더(`public/models/`)에 배치하면 게임이 자동으로 로드하여 기존 로우폴리 기본 도형(Placeholder) 대신 렌더링합니다.

## 지원하는 파일 경로
- **농막 모델**
  - 공용: `cabin.glb` (`/models/cabin.glb`)
  - 티어별 전용(우선 로드): `cabin_lv1.glb`, `cabin_lv2.glb`, `cabin_lv3.glb`
  - 창문 메쉬 또는 재질 이름에 `win`, `glass`, `window`, `창`이 포함되어 있으면 밤 시간대 따뜻한 창문 발광(`emissive`)이 자동으로 적용됩니다.
- **작물 모델**
  - 방울토마토: `crop_tomato.glb` (`/models/crop_tomato.glb`)
  - 유기농 상추(선택): `crop_lettuce.glb` (`/models/crop_lettuce.glb`)
  - 꿀고구마(선택): `crop_sweetpotato.glb` (`/models/crop_sweetpotato.glb`)
- **울타리 모델**
  - 울타리: `fence.glb` (`/models/fence.glb`)
- **동물 모델**
  - 고양이: `cat.glb` (`/models/cat.glb`, 고양이 밥그릇 배치 시 자동 등장하며 내장 애니메이션이 있으면 `AnimationMixer`로 자동 재생)
- **마당 꾸미기·환경 모델 (적용됨)**
  - 불멍 화로대: `bonfire.fbx` (`/models/bonfire.fbx` + `Main_texture.png`, 숯불·불꽃·불티·조명 효과 연동)
  - 배경 나무·돌·구름: `farming/Plant_Pine_01*.fbx` (`Plant_Pine_Ice_01*.fbx` 겨울 전환), `farming/Rock_A_01~04.fbx`, `farming/Cloud_01~03.fbx` (+ `farming/Color_Palette_01.png`)
  - 크리스마스 트리 & 눈사람: `christmas/New_Year_tree.fbx`, `christmas/snowman.fbx` (+ `christmas/texture_main.png`)

## 자동 Fallback 및 정규화 동작
1. **무에러 Fallback**: 해당 `.glb` 파일이 아직 없거나 손상된 경우, 에러 없이 기본 로우폴리 도형(Placeholder)을 자동으로 렌더링합니다.
2. **자동 스케일링 & 바닥 정렬 (`y = 0`)**: `assetLoader.js`의 `normalizeModelToGround()` 유틸리티가 모델의 Bounding Box를 계산하여 목표 크기(`targetSize`)에 맞게 비율을 유지하며 스케일링하고, XZ 중심 정렬 및 바닥면 `y = 0` 정렬을 자동으로 수행합니다.

## Draco 압축 모델 사용 시
Draco 압축이 적용된 `.glb` 파일을 오프라인/로컬 환경에서도 디코딩하려면, `npm install` 후 아래 폴더의 디코더 파일들을 `public/draco/`로 복사하세요.
- 원본: `node_modules/three/examples/jsm/libs/draco/gltf/`
- 대상: `farm-3d/public/draco/`
