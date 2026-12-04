--[[
  Lightroom Classic publish service for mannydevelops.com.
  Install: File → Plug-in Manager → Add, and choose this .lrplugin folder.
]]

return {
  LrSdkVersion = 10.0,
  LrSdkMinimumVersion = 6.0,

  LrToolkitIdentifier = 'com.mannydevelops.lightroom.publish',
  LrPluginName = 'mannydevelops.com',
  LrPluginInfoUrl = 'https://www.mannydevelops.com',

  LrExportServiceProvider = {
    title = 'mannydevelops.com',
    file = 'PublishServiceProvider.lua',
  },

  VERSION = { major = 1, minor = 0, revision = 0, build = 1 },
}
