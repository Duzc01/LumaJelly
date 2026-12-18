Pod::Spec.new do |s|
  s.name           = 'DlnaCast'
  s.version        = '1.0.0'
  s.summary        = 'Zero-dependency UPnP/DLNA discovery and AVTransport control'
  s.description    = 'Native iOS module for discovering LAN DLNA/UPnP MediaRenderer TVs and controlling playback via SOAP.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '15.6', :tvos => '15.0' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
