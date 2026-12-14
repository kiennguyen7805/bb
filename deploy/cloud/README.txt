BangBang private cloud (one player)

This package prepares deployment; it does not create or pay for a cloud VM.
Use Oracle Always Free resources only. Do not upgrade to Pay As You Go.
Verify the current free allowance, Always Free eligibility and cost estimate
in the Oracle console before creating anything. A trial credit is not an
ongoing free allowance. Availability and free-tier policies may change.

1. Create an Oracle Free Tier account yourself; keep card details private.
2. Create an eligible Ubuntu VM in your home region within the current free
   limits. Save its SSH private key. Allow SSH (TCP 22) from your IP only.
   Do not open 19083 or 49119 to the Internet.
3. Install Docker Engine and the Docker Compose plugin on that VM using
   Docker's official Ubuntu instructions: https://docs.docker.com/engine/install/ubuntu/
4. Stop the local game server before copying its database. Back up data first.
   Upload server/, www/, data/, deploy/cloud/ and .dockerignore to ~/bangbang.
   Do not upload runtime/, android_app/, APK or ZIP archives. Do not share
   saves or admin keys publicly. Never overwrite an existing cloud save.
5. On the VM, from ~/bangbang:
      sudo docker compose -f deploy/cloud/compose.yaml up -d --build
      sudo docker compose -f deploy/cloud/compose.yaml logs --tail 60
   Data is mounted from ~/bangbang/data and survives container replacement.
   The server is reachable only through SSH; admin buff is disabled.
6. On Windows, stop the local server, then from the project directory:
      powershell -File deploy/cloud/Connect-Cloud.ps1 -CloudHost VM_IP -KeyFile C:\path\key.pem
   Keep the tunnel window open. Open http://127.0.0.1:19083/html5/ in Edge.
   Do not run Choi_Ngay.bat: that starts the local server again.
7. To stop cloud compute software (this does not delete the VM):
      sudo docker compose -f deploy/cloud/compose.yaml stop
   To back up SQLite safely, stop the container and copy data/ privately.

ARM VMs use the Python fallback; shipped native extensions may be x86 only.
No Python packages or paid domain/TLS service are required by this setup.
Cloud deployment and gameplay still need validation on your actual VM.
