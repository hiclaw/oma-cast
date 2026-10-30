import QtQuick
import qs.Commons

// The dictionary detail panel (↵ on the Dictionary row): the full ECDICT
// entry, scrollable because a common word can carry dozens of senses.
Rectangle {
  id: panel

  property string title: ""
  property var rows: []
  property var look: null
  property real zoom: 1
  property real maxHeight: 400
  property real maxWidth: 480

  function px(v) { return Math.round(Style.space(v) * panel.zoom) }

  function scrollBy(delta) {
    var limit = Math.max(0, flick.contentHeight - flick.height)
    flick.contentY = Math.max(0, Math.min(limit, flick.contentY + delta))
  }

  width: Math.min(px(480), panel.maxWidth)
  height: Math.min(content.implicitHeight + px(32), maxHeight)
  radius: Math.max(Style.cornerRadius, px(8))
  color: look.background
  border.width: 1
  border.color: Util.alpha(look.foreground, 0.15)

  Flickable {
    id: flick
    anchors.fill: parent
    anchors.margins: panel.px(16)
    contentWidth: width
    contentHeight: content.implicitHeight
    clip: true
    boundsBehavior: Flickable.StopAtBounds
    flickableDirection: Flickable.VerticalFlick

    Column {
      id: content
      width: flick.width
      spacing: panel.px(10)

      Text {
        width: parent.width
        textFormat: Text.PlainText
        text: panel.title
        color: panel.look.foreground
        elide: Text.ElideRight
        font.family: panel.look.fontFamily
        font.pixelSize: Math.round(Style.font.heading * panel.zoom)
        font.bold: true
      }

      Rectangle {
        width: parent.width
        height: 1
        color: Util.alpha(panel.look.foreground, 0.1)
      }

      Repeater {
        model: panel.rows

        Column {
          required property var modelData
          width: content.width
          spacing: panel.px(2)

          Text {
            width: parent.width
            textFormat: Text.PlainText
            text: modelData.label
            color: panel.look.foreground
            opacity: 0.55
            font.family: panel.look.fontFamily
            font.pixelSize: Math.round(Style.font.caption * panel.zoom)
          }
          Text {
            width: parent.width
            text: modelData.value
            color: panel.look.foreground
            wrapMode: Text.WrapAtWordBoundaryOrAnywhere
            textFormat: Text.PlainText
            font.family: panel.look.fontFamily
            font.pixelSize: Math.round(Style.font.bodySmall * panel.zoom)
            lineHeight: 1.15
          }
        }
      }
    }
  }

  WheelHandler {
    onWheel: function(event) {
      panel.scrollBy(-event.angleDelta.y / 2)
      event.accepted = true
    }
  }
}
