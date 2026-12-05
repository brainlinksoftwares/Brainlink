Attribute VB_Name = "BrainlinkCertificateQR"
' Brainlink Softwares - certificate verification QR code for Microsoft Word
'
' Macro: InsertVerificationQR
'   1. Finds the credential ID typed in the open certificate
'      (e.g. BLS-CERT-INT-K7Q4-M9XD-H), or asks for it.
'   2. Builds the link https://www.brainlink.in/verify-certificate/<ID>
'   3. Puts a QR code for that link where the certificate's QR code is
'      (replacing the old one), or at the cursor if there is none.
'
' The QR code is drawn by Word itself (DISPLAYBARCODE field): it works
' offline and nothing is sent to any website. Change the ID and run the
' macro again to refresh the QR code.
'
' Install once: Word > Alt+F11 > File > Import File... > choose this .bas file.
' Run: Alt+F8 > InsertVerificationQR > Run (or add it to the Quick Access Toolbar).

Option Explicit

Private Const VERIFY_BASE As String = "https://www.brainlink.in/verify-certificate/"
Private Const QR_SCALE As Long = 60      ' QR size in percent (60 = about 2.4 cm)
Private Const ID_PATTERN As String = "BLS-CERT-INT-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]"
Private Const LEGACY_PATTERN As String = "BLS-CERT-(\d{4}-[A-Z]{3}-\d{3,4}|INT-[A-Z]{3}\d{6,8})"

Public Sub InsertVerificationQR()
    Dim doc As Document
    If Documents.Count = 0 Then
        MsgBox "Open a certificate first.", vbExclamation, "Brainlink QR"
        Exit Sub
    End If
    Set doc = ActiveDocument

    Dim credId As String
    credId = FindCredentialId(doc)
    If credId = "" Then
        credId = AskForCredentialId("")
        If credId = "" Then Exit Sub
    End If

    Dim url As String
    url = VERIFY_BASE & credId

    Dim fieldCode As String
    fieldCode = "DISPLAYBARCODE """ & url & """ QR \q 2 \s " & QR_SCALE

    ' 1) An existing QR field: just point it at the new link.
    Dim fld As Field
    For Each fld In doc.Fields
        If InStr(1, fld.Code.Text, "DISPLAYBARCODE", vbTextCompare) > 0 Then
            fld.Code.Text = " " & fieldCode & " "
            fld.Update
            Done credId, url, "updated"
            Exit Sub
        End If
    Next fld

    ' 2) The QR picture from a generated certificate: replace it.
    Dim target As Range
    Dim shp As InlineShape
    For Each shp In doc.InlineShapes
        If InStr(1, shp.Title, "QR", vbTextCompare) > 0 _
           Or InStr(1, shp.AlternativeText, "verify-certificate", vbTextCompare) > 0 Then
            Set target = shp.Range
            shp.Delete
            Exit For
        End If
    Next shp

    ' 3) Otherwise: at the cursor.
    If target Is Nothing Then Set target = Selection.Range
    target.Collapse wdCollapseStart

    Set fld = doc.Fields.Add(Range:=target, Type:=wdFieldEmpty, Text:=fieldCode, PreserveFormatting:=False)
    fld.Update
    Done credId, url, "added"
End Sub

' Finds the credential ID in the document text. If several different IDs
' are found, asks which one to use.
Private Function FindCredentialId(doc As Document) As String
    Dim text As String
    text = UCase$(Replace(doc.Content.Text, "/", "-"))

    Dim re As Object, matches As Object, m As Object
    Set re = CreateObject("VBScript.RegExp")
    re.Global = True
    re.IgnoreCase = False

    Dim found As String, list As String, count As Long
    Dim pattern As Variant
    For Each pattern In Array(ID_PATTERN, LEGACY_PATTERN)
        re.pattern = "\b" & pattern & "\b"
        Set matches = re.Execute(text)
        For Each m In matches
            If InStr(1, "|" & list & "|", "|" & m.Value & "|") = 0 Then
                list = list & IIf(list = "", "", "|") & m.Value
                count = count + 1
                If found = "" Then found = m.Value
            End If
        Next m
    Next pattern

    If count > 1 Then
        FindCredentialId = AskForCredentialId(found, "This document contains more than one ID:" & vbCrLf & Replace(list, "|", vbCrLf))
    Else
        FindCredentialId = found
    End If
End Function

Private Function AskForCredentialId(defaultId As String, Optional note As String = "") As String
    Dim prompt As String, answer As String
    prompt = IIf(note = "", "", note & vbCrLf & vbCrLf) & _
             "Enter the credential ID for this certificate" & vbCrLf & "(e.g. BLS-CERT-INT-K7Q4-M9XD-H):"
    Do
        answer = InputBox(prompt, "Brainlink QR", defaultId)
        If answer = "" Then Exit Function ' cancelled
        answer = NormalizeId(answer)
        If IsValidId(answer) Then
            AskForCredentialId = answer
            Exit Function
        End If
        MsgBox """" & answer & """ is not a valid credential ID." & vbCrLf & _
               "Format: BLS-CERT-INT-XXXX-XXXX-X, e.g. BLS-CERT-INT-K7Q4-M9XD-H", vbExclamation, "Brainlink QR"
        defaultId = answer
    Loop
End Function

Private Function NormalizeId(ByVal s As String) As String
    Dim p As Long
    s = Trim$(s)
    p = InStr(1, s, "/verify-certificate/", vbTextCompare)   ' a pasted link
    If p > 0 Then s = Mid$(s, p + Len("/verify-certificate/"))
    s = UCase$(Replace(Replace(s, "/", "-"), " ", ""))
    Do While Right$(s, 1) = "-"
        s = Left$(s, Len(s) - 1)
    Loop
    NormalizeId = s
End Function

Private Function IsValidId(s As String) As Boolean
    Dim re As Object
    Set re = CreateObject("VBScript.RegExp")
    re.pattern = "^(" & ID_PATTERN & "|" & LEGACY_PATTERN & ")$"
    IsValidId = re.Test(s)
End Function

Private Sub Done(credId As String, url As String, what As String)
    MsgBox "QR code " & what & " for " & credId & vbCrLf & vbCrLf & url & vbCrLf & vbCrLf & _
           "Make sure this certificate is saved in the database, or the link will show ""not found"".", _
           vbInformation, "Brainlink QR"
End Sub
