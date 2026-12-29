เนื้อหาเว็บใหม่ 6 แท็บ (รวมสลับแบต 2 ชุดที่สร้างใหม่จากภาพหน้าจอ)
1) เอา content.enc ไปทับไฟล์ content.enc ใน repo
2) Vercel > Settings > Environment Variables แก้ CONTENT_KEY เป็นค่าใน CONTENT_KEY.txt (64 ตัวอักษร) แล้ว Redeploy
3) เก็บ CONTENT_KEY.txt ไว้เอง ห้ามอัปโหลดขึ้น GitHub
คำเตือน: จะทับเนื้อหาเดิมทั้งหมด แท็บสลับแบตเดิมของคุณจะถูกแทนด้วยเวอร์ชันที่ผมสร้างใหม่
