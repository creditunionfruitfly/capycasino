// Exact optimal hold/draw return. Build with c++ -O3 -std=c++17 draw-poker.cpp.
// Supply the three gross pay tables in catalog order (9 + 10 + 11 integers).
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <iomanip>
#include <iostream>
#include <vector>

using Hand = std::array<int,5>;
using Scores = std::array<int64_t,3>;
static int choose[53][6]{}, offset[6]{}, table[3][11]{};

template<class F> void enumerate(F visit) {
    Hand h{};
    for(h[4]=4;h[4]<52;h[4]++)
    for(h[3]=3;h[3]<h[4];h[3]++)
    for(h[2]=2;h[2]<h[3];h[2]++)
    for(h[1]=1;h[1]<h[2];h[1]++)
    for(h[0]=0;h[0]<h[1];h[0]++) visit(h);
}

int category(const Hand& h,int game) {
    int count[13]{}, suits=0, bits=0, jokers=0;
    for(int card:h){
        int rank=card%13;
        if(game==1 && rank==0){++jokers;continue;}
        ++count[rank]; bits|=1<<rank; suits|=1<<(card/13);
    }
    int top=0,next=0,rank=0;
    for(int r=0;r<13;++r){
        if(count[r]>top){next=top;top=count[r];rank=r;}
        else if(count[r]>next)next=count[r];
    }
    bool flush=(suits&(suits-1))==0;
    bool straight=top==1 && !(bits&~0x100f);
    for(int low=0;low<=8;++low)straight|=(top==1 && !(bits&~(31<<low)));
    bool royal=flush && top==1 && !(bits&255);
    if(game==1){
        if(royal && !jokers)return 0;
        if(jokers==4)return 1;
        if(royal)return 2;
        if(top+jokers==5)return 3;
        if(flush && straight)return 4;
        if(top+jokers==4)return 5;
        if(top+next+jokers==5 && next>=1)return 6;
        if(flush)return 7;
        if(straight)return 8;
        return top+jokers==3?9:-1;
    }
    if(royal)return 0;
    if(flush && straight)return 1;
    if(top==4)return game==0?2:(rank==12?2:(rank<=2?3:4));
    const int shift=game==2?2:0;
    if(top==3 && next==2)return 3+shift;
    if(flush)return 4+shift;
    if(straight)return 5+shift;
    if(top==3)return 6+shift;
    if(next==2)return 7+shift;
    return top==2 && rank>=9?8+shift:-1;
}

int main(int argc,char** argv){
    if(argc!=31){std::cerr<<"Expected 30 integer payouts.\n";return 1;}
    int arg=1;
    for(int game=0;game<3;game++)for(int i=0;i<9+game;i++)table[game][i]=std::atoi(argv[arg++]);
    for(int n=0;n<=52;n++){
        choose[n][0]=1;
        for(int k=1;k<=5 && k<=n;k++)choose[n][k]=choose[n-1][k]+choose[n-1][k-1];
    }
    for(int k=1;k<=5;k++)offset[k]=offset[k-1]+choose[52][k-1];
    std::vector<Scores> totals(offset[5]+choose[52][5]);
    std::array<int,32> size{},last{},parent{};
    for(int mask=1;mask<32;mask++){
        last[mask]=31-__builtin_clz((unsigned)mask);
        parent[mask]=mask^(1<<last[mask]);
        size[mask]=size[parent[mask]]+1;
    }
    auto subsetIds=[&](const Hand& h){
        std::array<int,32> ids{};
        for(int m=1;m<32;m++)ids[m]=ids[parent[m]]+choose[h[last[m]]][size[m]];
        for(int m=1;m<32;m++)ids[m]+=offset[size[m]];
        return ids;
    };
    enumerate([&](const Hand& h){
        Scores pay{};
        for(int g=0;g<3;g++){const int c=category(h,g);if(c>=0)pay[g]=table[g][c];}
        for(int key:subsetIds(h))for(int g=0;g<3;g++)totals[key][g]+=pay[g];
    });
    std::array<long double,3> optimal{};
    enumerate([&](const Hand& h){
        auto ids=subsetIds(h);
        std::array<Scores,32> values;
        for(int m=0;m<32;m++)values[m]=totals[ids[m]];
        // Inclusion-exclusion removes final hands containing any discarded original card.
        for(int bit=1;bit<32;bit*=2)for(int m=0;m<32;m++)if(!(m&bit))
            for(int g=0;g<3;g++)values[m][g]-=values[m|bit][g];
        for(int g=0;g<3;g++){
            long double best=0;
            for(int m=0;m<32;m++)best=std::max(best,(long double)values[m][g]/choose[47][5-size[m]]);
            optimal[g]+=best;
        }
    });
    std::cout<<std::setprecision(12);
    for(auto result:optimal)std::cout<<result/choose[52][5]<<"\n";
}
