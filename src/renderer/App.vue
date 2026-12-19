<template>
  <div id="container" class="view-container">
    <layout-aside id="left" />
    <div id="right">
      <layout-toolbar id="toolbar" />
      <layout-view id="view" />
      <layout-play-bar id="player" />
    </div>
    <layout-icons />
    <layout-change-log-modal />
    <layout-update-modal />
    <layout-sync-mode-modal />
    <layout-sync-auth-code-modal />
    <layout-play-detail />
  </div>
</template>

<script setup>
import { onMounted } from '@common/utils/vueTools'
import useApp from '@renderer/core/useApp'

useApp()

onMounted(() => {
  document.getElementById('root').style.display = 'block'
})

</script>


<style lang="less">
@import './assets/styles/index.less';
@import './assets/styles/layout.less';

html {
  height: 100vh;
  width: 100vw;
  overflow: hidden;
}
html, body {
  box-sizing: border-box;
}

body {
  user-select: none;
  height: 100%;
  width: 100%;
  overflow: hidden;
}
#root {
  height: 100%;
  width: 100%;
  position: relative;
  overflow: hidden;
  color: var(--color-font);
  background: var(--background-image) var(--background-image-position) no-repeat;
  background-size: var(--background-image-size);
  transition: background-color @transition-normal, color @transition-normal;
  background-color: var(--color-content-background);
  box-sizing: border-box;
}

.disableAnimation * {
  transition: none !important;
  animation: none !important;
}

.fullscreen {
  background-color: var(--color-content-background);
}

#container {
  position: relative;
  display: flex;
  height: 100%;
  width: 100%;
  min-width: 0;
  background-color: var(--color-app-background);
  isolation: isolate;
}

#left {
  flex: none;
  width: @width-app-left;
  position: relative;
  z-index: 2;
}
#right {
  flex: auto;
  display: flex;
  flex-flow: column nowrap;
  transition: background-color @transition-normal;
  background-color: var(--color-main-background);
  // 仅保留与侧边栏之间的分隔线，上右下贴边不再留边框
  border-left: 1px solid var(--color-primary-light-700-alpha-300);
  overflow: hidden;
  min-width: 0;
}
#toolbar {
  flex: none;
  min-width: 0;
  overflow: visible;
}
#player {
  flex: none;
  min-width: 0;
  overflow: hidden;
}
#view {
  position: relative;
  flex: auto;
  // display: flex;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
}

.view-container {
  transition: opacity @transition-normal;
}
#root.show-modal > .view-container {
  opacity: .9;
}
#view.show-modal > .view-container {
  opacity: .2;
}

</style>

